// The design values scripts need in JavaScript. Colours are palette.json (applyOrcaTheme writes them as --oui-<role>);
// sizes used in CSS are the --oui-* variables of base.css.
import palette from './palette.json';

export const metrics = {
  fontSize: 13, smallFontSize: 12,
  control: 32, smallControl: 26,
  radiusSmall: 3, radius: 4, radiusPanel: 6, radiusDialog: 8,
} as const;

export { palette };
