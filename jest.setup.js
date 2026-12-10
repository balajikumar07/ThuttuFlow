/* global jest */
require('react-native-gesture-handler/jestSetup');

// Jest has no UI thread: use small stand-ins for Reanimated/Worklets and the sheet library.
jest.mock('react-native-reanimated', () => require('./__tests__/mocks/reanimated'));
jest.mock('react-native-worklets', () => ({}));
jest.mock('@gorhom/bottom-sheet', () => require('@gorhom/bottom-sheet/mock'));
