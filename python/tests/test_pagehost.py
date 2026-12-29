"""python3 -m unittest discover -s python/tests (part of npm run check). A real threaded http.server on 127.0.0.1."""

import http.client
import http.server
import json
import os
import re
import socketserver
import sys
import threading
import time
import unittest

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))

import pagehost  # noqa: E402

KEY = "k" * 32
SID = "0123456789abcdef0123456789abcdef"


class Limiter:
    def __init__(self):
        self.wrong, self.lock = 0, False

    def wrong_key(self):
        self.wrong += 1

    def locked(self):
        return self.lock


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True


class Channel(unittest.TestCase):
    def test_burst_preserves_replies_and_latest_frame(self):
        logs = []
        ch = pagehost.Channel(log=logs.append)
        ch.incoming("b", {})
        cmd = ch.incoming("a", {"id": 1})
        ch.push({"type": "reply", "id": cmd["id"]})
        for i in range(400):
            ch.push({"type": "status", "n": i})
            ch.push({"type": "frame", "n": i})
        seq, batch = ch.batch("a", 0, 0)
        self.assertEqual(batch[0], {"type": "reply", "id": 1})
        self.assertEqual(ch.batch("a", 0, 0)[1], batch)
        self.assertFalse(ch.poll("a", 0, seq + 1))
        other = ch.poll("b", 0)
        self.assertFalse(any(m["type"] == "reply" for m in other))
        for messages in (batch, other):
            self.assertEqual(len(messages), 200)
            self.assertEqual([m["n"] for m in messages if m["type"] == "frame"], [399])
        for i in range(201):
            ch.push({"type": "reply", "id": ch.incoming("a", {"id": i})["id"]})
        ch.push({"type": "status"})
        self.assertEqual([m["id"] for m in ch.poll("a", 0)], list(range(200)))
        self.assertEqual(len(logs), 1)
        self.assertIn("saturated", logs[0])

    def test_replies_reach_only_the_page_that_asked(self):
        ch = pagehost.Channel()
        other = "f" * 32
        ch.poll(other, 0)
        msg = ch.incoming(SID, {"type": "cmd", "id": 7})
        self.assertTrue(msg["id"].startswith(pagehost.REPLY_PREFIX))
        self.assertTrue(ch.push({"type": "reply", "id": msg["id"], "result": 1}))
        self.assertFalse(ch.push({"type": "reply", "id": 7, "result": "the plugin tab's"}))
        self.assertFalse(ch.push({"type": "status", "data": {}}))
        self.assertEqual(ch.poll(SID, 0), [{"type": "reply", "id": 7, "result": 1}, {"type": "status", "data": {}}])
        self.assertEqual(ch.poll(other, 0), [{"type": "status", "data": {}}])

    def test_a_message_without_id_is_unchanged_and_string_ids_come_back(self):
        ch = pagehost.Channel()
        self.assertEqual(ch.incoming(SID, {"type": "lease"}), {"type": "lease"})
        msg = ch.incoming(SID, {"type": "cmd", "id": "a:b"})
        ch.push({"type": "reply", "id": msg["id"]})
        self.assertEqual(ch.poll(SID, 0), [{"type": "reply", "id": "a:b"}])

    def test_poll_waits_for_a_message(self):
        ch = pagehost.Channel()
        ch.poll(SID, 0)
        threading.Timer(0.2, ch.push, args=({"type": "status"},)).start()
        started = time.monotonic()
        self.assertEqual(ch.poll(SID, 5), [{"type": "status"}])
        self.assertLess(time.monotonic() - started, 2)

    def test_a_lost_answer_is_sent_again_until_acknowledged(self):
        # KBR-007: poll() emptied the queue before the HTTP answer arrived; a lost answer lost its replies.
        ch = pagehost.Channel()
        ch.batch(SID, 0, ack=0)
        ch.push({"type": "status", "n": 1})
        seq, got = ch.batch(SID, 0, ack=0)
        self.assertEqual((seq, got), (1, [{"type": "status", "n": 1}]))
        ch.push({"type": "status", "n": 2})
        self.assertEqual(ch.batch(SID, 0, ack=0), (2, [{"type": "status", "n": 1}, {"type": "status", "n": 2}]))   # 1 never arrived
        self.assertEqual(ch.batch(SID, 0, ack=2), (2, []))   # arrived: nothing again
        ch.push({"type": "status", "n": 3})
        self.assertEqual(ch.poll(SID, 0), [{"type": "status", "n": 3}])   # no ack (an older page): as before
        self.assertEqual(ch.poll(SID, 0), [])

    def test_replaying_a_full_batch_keeps_newer_replies_for_the_next_poll(self):
        ch = pagehost.Channel()
        cmd = ch.incoming(SID, {"type": "cmd", "id": 7})
        other = "e" * 32
        ch.poll(other, 0)
        statuses = [{"type": "status", "n": i} for i in range(pagehost.QUEUE_MAX)]
        for status in statuses:
            ch.push(status)
        _, first = ch.batch(SID, 0, ack=0)
        ch.push({"type": "reply", "id": cmd["id"], "result": "saved"})
        ch.push({"type": "frame", "n": 1})
        for _ in range(2):
            seq, replay = ch.batch(SID, 0, ack=0)
            self.assertEqual(replay, statuses)
        self.assertEqual(first, statuses)
        ch.push({"type": "frame", "n": 2})
        seq, remaining = ch.batch(SID, 0, ack=seq)
        self.assertEqual(remaining, [{"type": "reply", "id": 7, "result": "saved"}, {"type": "frame", "n": 2}])
        self.assertEqual(ch.poll(SID, 0, ack=seq), [])
        self.assertFalse(any(m["type"] == "reply" for m in ch.poll(other, 0)))

    def test_redelivery_fills_only_the_remaining_space_in_a_batch(self):
        ch = pagehost.Channel()
        ch.poll(SID, 0)
        ch.push({"n": 0})
        _, first = ch.batch(SID, 0, ack=0)
        for n in range(1, pagehost.QUEUE_MAX + 1):
            ch.push({"n": n})
        seq, replay = ch.batch(SID, 0, ack=0)
        self.assertEqual(first, [{"n": 0}])
        self.assertEqual(replay, [{"n": n} for n in range(pagehost.QUEUE_MAX)])
        self.assertEqual(ch.poll(SID, 0, ack=seq), [{"n": pagehost.QUEUE_MAX}])

    def test_a_page_asleep_for_minutes_keeps_its_replies(self):
        now = [0.0]
        ch = pagehost.Channel(clock=lambda: now[0])
        msg = ch.incoming(SID, {"type": "cmd", "id": 5})
        ch.batch(SID, 0, ack=0)
        now[0] += pagehost.SESSION_IDLE + 120   # asleep: no poll for three minutes
        self.assertFalse(ch.active())
        self.assertTrue(ch.push({"type": "reply", "id": msg["id"], "result": "ok"}))
        self.assertEqual(ch.batch(SID, 0, ack=0)[1], [{"type": "reply", "id": 5, "result": "ok"}])
        now[0] += pagehost.SESSION_KEEP + 1
        ch.push({"type": "status"})
        self.assertEqual(ch.poll("e" * 32, 0), [])   # long gone: dropped, its queue with it
        self.assertNotIn(SID, ch._sessions)

    def test_idle_pages_are_forgotten_and_queues_are_bounded(self):
        now = [0.0]
        ch = pagehost.Channel(clock=lambda: now[0])
        ch.poll(SID, 0)
        for i in range(pagehost.QUEUE_MAX + 10):
            ch.push({"type": "status", "n": i})
        got = ch.poll(SID, 0)
        self.assertEqual((len(got), got[0]["n"]), (pagehost.QUEUE_MAX, 10))
        self.assertTrue(ch.active())
        now[0] += pagehost.SESSION_KEEP + 1
        self.assertFalse(ch.active())
        ch.push({"type": "status"})
        self.assertEqual(ch.poll("e" * 32, 0), [])   # the idle page went, and nothing was queued for it

    def test_only_the_latest_camera_picture_waits(self):
        ch = pagehost.Channel()
        ch.poll(SID, 0)
        for i in range(3):
            ch.push({"type": "frame", "n": i})
            ch.push({"type": "video", "n": i})
        self.assertEqual([m["type"] + str(m["n"]) for m in ch.poll(SID, 0)], ["video0", "video1", "frame2", "video2"])

    def test_close_wakes_a_poll(self):
        ch = pagehost.Channel()
        threading.Timer(0.2, ch.close).start()
        started = time.monotonic()
        self.assertEqual(ch.poll(SID, 10), [])
        self.assertLess(time.monotonic() - started, 2)


class Http(unittest.TestCase):
    def setUp(self):
        self.messages, self.limiter = [], Limiter()
        self.host = pagehost.PageHost(lambda: '<!doctype html><script type="application/json" id="b">{}</script><p>page</p><script type="module">1</script>', self.on_message, lambda: KEY, self.limiter,
                                      log=lambda m: None)
        host = self.host

        class Handler(http.server.BaseHTTPRequestHandler):
            def log_message(self, *a):
                pass

            def do_GET(self):
                self._go()

            def do_POST(self):
                self._go()

            def _go(self):
                if host.handles(self.command, self.path):
                    host.handle(self, self.server.server_address[1])
                else:
                    self.send_error(404)
        self.server = Server(("127.0.0.1", 0), Handler)
        self.port = self.server.server_address[1]
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        self.addCleanup(self.host.channel.close)

    def on_message(self, message):
        self.messages.append(message)
        if message.get("type") == "hello":
            self.host.channel.push({"type": "reply", "id": message["id"], "result": "hi"})

    def request(self, method, path, body=None, key=KEY, headers=None, host=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        h = {"Host": host or "127.0.0.1:%d" % self.port, "X-Orca-Session": SID, "Content-Type": "application/json"}
        if key is not None:
            h["X-Api-Key"] = key
        h.update(headers or {})
        conn.request(method, path, body=None if body is None else json.dumps(body), headers=h)
        resp = conn.getresponse()
        data = resp.read()
        conn.close()
        return resp.status, data, resp

    def test_page_with_a_strict_csp_and_no_key(self):
        status, data, resp = self.request("GET", "/", key=None, headers={"Sec-Fetch-Site": "none"})
        self.assertEqual(status, 200)
        csp = resp.getheader("Content-Security-Policy")
        nonce = re.search(r"script-src 'nonce-([\w-]+)';", csp).group(1)
        self.assertEqual(data.decode().count('<script nonce="%s" ' % nonce), 2)   # every script of the page, no other
        self.assertEqual(csp, pagehost.CSP % nonce)
        for part in ("default-src 'none'", "frame-ancestors 'none'", "connect-src 'self'", "base-uri 'none'"):
            self.assertIn(part, csp)
        self.assertNotIn("unsafe-inline' ; script", csp)
        self.assertNotIn(nonce, self.request("GET", "/", key=None)[2].getheader("Content-Security-Policy"))   # a new one each time
        self.assertEqual(resp.getheader("X-Frame-Options"), "DENY")
        self.assertEqual(resp.getheader("Cache-Control"), "no-store")

    def test_message_and_its_reply(self):
        origin = {"Origin": "http://127.0.0.1:%d" % self.port, "Sec-Fetch-Site": "same-origin",
                  "Referer": "http://127.0.0.1:%d/" % self.port}
        self.assertEqual(self.request("POST", "/orca/message", {"type": "hello", "id": 1}, headers=origin)[0], 204)
        status, data, _ = self.request("POST", "/orca/poll", {}, headers=origin)
        self.assertEqual((status, json.loads(data)), (200, {"messages": [{"type": "reply", "id": 1, "result": "hi"}], "seq": 1}))
        # The page did not get that answer (ack 0): the reply comes again; once acknowledged, not again.
        self.assertEqual(json.loads(self.request("POST", "/orca/poll", {"ack": 0}, headers=origin)[1])["messages"],
                         [{"type": "reply", "id": 1, "result": "hi"}])
        self.host.channel.push({"type": "status"})
        self.assertEqual(json.loads(self.request("POST", "/orca/poll", {"ack": 2}, headers=origin)[1]), {"messages": [{"type": "status"}], "seq": 3})

    def test_localhost_is_the_same_page(self):
        host = "localhost:%d" % self.port
        status, _, _ = self.request("POST", "/orca/message", {"type": "lease"}, host=host, headers={"Origin": "http://" + host})
        self.assertEqual(status, 204)

    def test_foreign_host_origin_referer_and_site_refused(self):
        cases = [{"host": "evil.example:%d" % self.port}, {"headers": {"Origin": "https://evil.example"}},
                 {"headers": {"Origin": "null"}}, {"headers": {"Origin": "http://127.0.0.1:1"}},
                 {"headers": {"Referer": "https://evil.example/x"}}, {"headers": {"Referer": "http://127.0.0.1:%d.evil.example/" % self.port}},
                 {"headers": {"Sec-Fetch-Site": "cross-site"}}, {"headers": {"Sec-Fetch-Site": "same-site"}}]
        self.assertEqual(self.request("POST", "/orca/message", {"type": "x"}, headers={"Sec-Fetch-Site": "none"})[0], 403)   # not a fetch()
        for case in cases:
            for method, path in (("GET", "/"), ("POST", "/orca/message")):
                status, data, _ = self.request(method, path, {"type": "hello", "id": 1}, **case)
                self.assertEqual(status, 403, (case, path))
                self.assertNotIn(b"page", data)
        self.assertEqual(self.messages, [])
        self.assertEqual(self.limiter.wrong, 0)

    def test_key_rules(self):
        self.assertEqual(self.request("POST", "/orca/message", {"type": "hello"}, key=None)[0], 401)
        self.assertEqual(self.limiter.wrong, 0)   # OrcaSlicer's first load, before it adds the key
        self.assertEqual(self.request("POST", "/orca/poll", {}, key="wrong")[0], 403)
        self.assertEqual(self.limiter.wrong, 1)
        self.limiter.lock = True
        self.assertEqual(self.request("POST", "/orca/message", {"type": "hello"})[0], 429)
        self.assertEqual(self.messages, [])

    def test_an_unreadable_plugin_key_is_not_a_wrong_key(self):
        self.host.key = lambda: ""
        for _ in range(3):
            self.assertEqual(self.request("POST", "/orca/message", {"type": "hello"})[0], 503)
        self.assertEqual((self.limiter.wrong, self.messages), (0, []))

    def test_bad_session_and_bodies(self):
        self.assertEqual(self.request("POST", "/orca/message", {"type": "x"}, headers={"X-Orca-Session": "../x"})[0], 400)
        self.assertEqual(self.request("POST", "/orca/message", {"type": "x"}, headers={"Content-Type": "text/plain"})[0], 400)
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        conn.request("POST", "/orca/message", body=b"{not json", headers={
            "Host": "127.0.0.1:%d" % self.port, "X-Api-Key": KEY, "X-Orca-Session": SID, "Content-Type": "application/json"})
        self.assertEqual(conn.getresponse().status, 400)
        conn.close()
        self.assertEqual(self.messages, [])

    def test_one_waiting_poll_per_page_at_most(self):
        # FND-023: every page the host keeps (SESSIONS_MAX) may hold its poll; one more gets 503.
        self.assertEqual(pagehost.POLLS_MAX, pagehost.SESSIONS_MAX)
        done = []
        sids = [c * 32 for c in "abcdef"[:pagehost.POLLS_MAX]]
        threads = [threading.Thread(target=lambda sid=sid: done.append(self.request("POST", "/orca/poll", {}, headers={"X-Orca-Session": sid})[0]),
                                    daemon=True) for sid in sids]
        for t in threads:
            t.start()
        time.sleep(0.3)
        self.assertEqual(self.request("POST", "/orca/poll", {})[0], 503)
        self.host.channel.push({"type": "status"})
        for t in threads:
            t.join(10)
        self.assertEqual(done, [200] * pagehost.POLLS_MAX)

    def test_a_closed_channel_answers_polls_with_503(self):
        # FND-024: an empty 200 at once made a page left open spin; 503 makes it back off.
        self.host.channel.close()
        self.assertEqual(self.request("POST", "/orca/poll", {})[0], 503)

    def test_a_poll_waiting_when_the_channel_closes_gets_503(self):
        got = []
        t = threading.Thread(target=lambda: got.append(self.request("POST", "/orca/poll", {})[0]), daemon=True)
        t.start()
        time.sleep(0.3)
        self.host.channel.close()
        t.join(10)
        self.assertEqual(got, [503])

    def test_handles_only_its_paths(self):
        self.assertTrue(pagehost.PageHost.handles("GET", "/?x=1"))
        self.assertFalse(pagehost.PageHost.handles("POST", "/"))
        self.assertFalse(pagehost.PageHost.handles("GET", "/orca/poll"))
        self.assertFalse(pagehost.PageHost.handles("GET", "/api/version"))



class ConnectSources(unittest.TestCase):
    """FND-013: a plugin adds hosts to connect-src through PageHost, not by patching the module's CSP."""

    def test_default_policy_is_unchanged(self):
        html, csp = pagehost.page_with_nonce("<script>1</script>")
        nonce = re.search(r'nonce="([^"]+)"', html).group(1)
        self.assertEqual(csp, pagehost.CSP % nonce)
        self.assertIn("connect-src 'self';", csp)

    def test_sources_are_appended_to_connect_src_only(self):
        _, csp = pagehost.page_with_nonce("<script>1</script>", ("https://*.example.com:*", "wss://cam.example.net"))
        self.assertIn("connect-src 'self' https://*.example.com:* wss://cam.example.net;", csp)
        self.assertEqual(csp.count("example"), 2)

    def test_page_host_serves_its_sources(self):
        host = pagehost.PageHost(lambda: "<p>x</p>", lambda m: None, lambda: KEY, connect_src=["https://*.example.com"])
        _, csp = pagehost.page_with_nonce("<p>x</p>", host.connect_src)
        self.assertIn("connect-src 'self' https://*.example.com;", csp)

    def test_a_source_that_could_change_the_policy_is_refused(self):
        for bad in ("https://a.example.com; script-src *", "'unsafe-inline'", "*", "https://a b", "", "data:",
                    "javascript:alert(1)", "https://a.example.com,x", None, 5):
            with self.assertRaises(ValueError, msg=repr(bad)):
                pagehost.PageHost(lambda: "", lambda m: None, lambda: KEY, connect_src=[bad])
        with self.assertRaises(ValueError):
            pagehost.PageHost(lambda: "", lambda m: None, lambda: KEY, connect_src="https://a.example.com")


class HandlerFailure(Http):
    """Codex review 2026-12: a message whose handler raised was answered 204, so the browser page took it as delivered
    and waited for a reply that never came. A failure status makes the page answer it itself (browserHost lost())."""

    def on_message(self, message):
        if message.get("type") == "boom":
            raise RuntimeError("handler bug")
        super().on_message(message)

    def test_a_raising_handler_is_a_failure_not_204(self):
        origin = {"Origin": "http://127.0.0.1:%d" % self.port, "Sec-Fetch-Site": "same-origin"}
        status, data, _ = self.request("POST", "/orca/message", {"type": "boom", "id": 3}, headers=origin)
        self.assertEqual((status, json.loads(data)), (500, {"error": "failed"}))
        self.assertEqual(self.request("POST", "/orca/message", {"type": "hello", "id": 4}, headers=origin)[0], 204)


if __name__ == "__main__":
    unittest.main()
