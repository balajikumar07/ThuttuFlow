/**
 * Test-only stand-in for react-native-reanimated (Jest has no UI thread).
 * Covers what our components use; animations jump to their end value.
 */
const React = require('react');
const { View, Text, ScrollView, Image } = require('react-native');

const id = (v) => v;
const AnimatedView = React.forwardRef((p, ref) => React.createElement(View, { ...p, ref }));
AnimatedView.displayName = 'Animated.View';

const animationBuilder = () => {
  const b = { duration: () => b, delay: () => b, springify: () => b, build: () => () => ({}) };
  return b;
};

module.exports = {
  __esModule: true,
  default: {
    View: AnimatedView,
    Text,
    ScrollView,
    Image,
    createAnimatedComponent: id,
  },
  useSharedValue: (v) => ({ value: v }),
  useAnimatedStyle: (fn) => fn(),
  useDerivedValue: (fn) => ({ value: fn() }),
  withTiming: id,
  withSpring: id,
  withRepeat: id,
  withSequence: (...vals) => vals[vals.length - 1],
  withDelay: (_d, v) => v,
  cancelAnimation: () => {},
  runOnJS: (fn) => fn,
  // Used by gesture-handler v3 hooks to check config values.
  isSharedValue: (v) => !!v && typeof v === 'object' && 'value' in v,
  Easing: { linear: id, ease: id, out: id, in: id, inOut: id, bezier: () => id },
  FadeIn: animationBuilder(),
  FadeOut: animationBuilder(),
  FadeInUp: animationBuilder(),
  FadeOutUp: animationBuilder(),
};
