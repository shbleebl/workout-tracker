import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';

// Photos only need a placeholder URL in tests (the test database doesn't
// keep real Blobs, and Node's own createObjectURL rejects what it returns).
URL.createObjectURL = () => 'blob:test';
URL.revokeObjectURL = () => {};
