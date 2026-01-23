/**
 * Font Size Constants - Shared across the mobile app
 * Defines a consistent typography scale for the application
 * 
 * Guidelines:
 * - Use these constants for all text elements
 * - Maintains visual hierarchy and consistency
 * - Easy to update globally if needed
 */

export const FontSizes = {
  // Bottom Tab text size
  tabBottom: 16,

  // Top Tab text size (navigation, header tabs)
  tabTop: 18,

  // Message text size (chat messages)
  message: 20,

  // Name/username in message/chat header
  nameInMessage: 24,

  // User name in profile screen
  nameInProfile: 28,

  // Additional sizes for extended use
  caption: 12,        // Small text (timestamps, helper text)
  body: 14,          // Body text (descriptions)
  subtitle: 16,      // Subtitle text (secondary headings)
  heading: 24,       // Large headings
  title: 32,         // Page titles
} as const;

// For easier destructuring
export const {
  tabBottom,
  tabTop,
  message,
  nameInMessage,
  nameInProfile,
  caption,
  body,
  subtitle,
  heading,
  title,
} = FontSizes;

/**
 * Line Height multipliers (recommended ratios)
 * Usage: multiply by font size to get line height
 */
export const LineHeights = {
  tight: 1.2,      // For headings
  normal: 1.5,     // For body text and standard usage
  relaxed: 1.75,   // For better readability in longer text
} as const;

/**
 * Font Weight constants
 * Use with NativeBase or custom styling
 */
export const FontWeights = {
  light: '300',
  normal: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
} as const;
