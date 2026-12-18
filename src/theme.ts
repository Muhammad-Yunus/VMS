import { createLightTheme, type BrandVariants, type Theme } from '@fluentui/react-components';

const vmsBrand: BrandVariants = {
  10: '#0D0B1A',
  20: '#1D183B',
  30: '#2D265D',
  40: '#3D347F',
  50: '#4E43A1',
  60: '#5F52C3',
  70: '#6E60D6',
  80: '#7C6EE6',
  90: '#8F82EB',
  100: '#A397F0',
  110: '#B7ADF4',
  120: '#CBC3F8',
  130: '#DFDAFB',
  140: '#EFECFD',
  150: '#F7F5FE',
  160: '#FCFBFF',
};

export const vmsLightTheme: Theme = {
  ...createLightTheme(vmsBrand),
  colorNeutralBackground1: '#FFFFFF',
  colorNeutralBackground2: '#F8F7FC',
  colorNeutralBackground3: '#F4F3F8',
  colorNeutralForeground1: '#1E1B39',
  colorNeutralForeground2: '#6E6A85',
  colorNeutralStroke1: '#EAE7F2',
  colorNeutralStroke2: '#E1DDF0',
  fontFamilyBase: '"Plus Jakarta Sans", "DM Sans", -apple-system, BlinkMacSystemFont, sans-serif',
  borderRadiusMedium: '10px',
  borderRadiusLarge: '14px',
  borderRadiusXLarge: '16px',
};
