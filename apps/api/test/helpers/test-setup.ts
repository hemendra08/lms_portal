import { afterAll } from 'vitest';
import { cleanupTrackedArtifacts } from './test-cleanup';

afterAll(async () => {
  await cleanupTrackedArtifacts();
});
