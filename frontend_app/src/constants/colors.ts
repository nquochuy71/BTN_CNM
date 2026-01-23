/**
 * Color Constants - Shared across the mobile app
 * Use these colors consistently throughout the application
 */

export const Colors = {
  // Primary
  primary: '#0068FF',

  // Background
  background: '#FFFFFF',
  backgroundSecondary: '#F2F2F2',

  // Text
  textPrimary: '#292929',
  textSecondary: '#999999',

  // Semantic
  success: '#34C759',
  error: '#FF3B30',

  // Variants (useful for hover, disabled states, etc)
  primaryLight: '#E3F2FD', // Light variant of primary
  primaryDark: '#004DB8',  // Dark variant of primary
  errorLight: '#FFEBEE',   // Light variant of error
  successLight: '#E8F5E9', // Light variant of success
  disabledBackground: '#F5F5F5',
  disabledText: '#BDBDBD',
  border: '#E0E0E0',
} as const;

// For easier destructuring
export const {
  primary,
  background,
  backgroundSecondary,
  textPrimary,
  textSecondary,
  success,
  error,
} = Colors;
