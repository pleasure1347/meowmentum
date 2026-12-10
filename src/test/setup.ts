import { configure } from '@testing-library/react';

// UI tests render whole pages in happy-dom. Run all together on a busy
// machine, they are slower than the 1 s that findBy* waits by default.
configure({ asyncUtilTimeout: 4000 });
