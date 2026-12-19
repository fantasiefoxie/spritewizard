import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSavedProjectsJson, upsertSavedProject } from './projectStorage';
import type { SavedProject } from '../types/sprite';

function makeDummyProject(id: string, name: string, updatedAt: number): SavedProject {
  return {
    id,
    name,
    updatedAt,
    activeClipId: 'clip_1',
    clips: [
      {
        id: 'clip_1',
        name: 'run',
        fps: 8,
        pingPong: false,
        frames: [],
      },
    ],
    settings: {
      importMode: 'frames',
      slice: { cols: 4, rows: 1, margin: 0, gutter: 0 },
      islandConfig: { mergeGap: 3, minSize: 6, rowTolerance: 24 },
      removeBg: false,
      autoCorner: true,
      bgColor: '#00ff00',
      bgTolerance: 32,
      floodFill: true,
      autoTrim: true,
      anchor: 'bottom-center',
      scaling: 'pixel',
      cellSizeMode: 'auto',
      customW: 64,
      customH: 64,
      padding: 2,
      layout: 'row',
      packCols: 4,
      packScope: 'all-clips',
      prefix: 'hero',
      atlasFormat: 'hash',
      showGridOverlay: true,
    },
  };
}

test('parseSavedProjectsJson handles empty, malformed, and valid project arrays', () => {
  assert.deepEqual(parseSavedProjectsJson(null), []);
  assert.deepEqual(parseSavedProjectsJson('not json'), []);
  assert.deepEqual(parseSavedProjectsJson(JSON.stringify([{ bad: true }])), []);

  const valid = makeDummyProject('p1', 'Knight', 1000);
  const parsed = parseSavedProjectsJson(JSON.stringify([valid]));
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].name, 'Knight');
});

test('upsertSavedProject updates existing project by ID and puts latest first', () => {
  const p1 = makeDummyProject('p1', 'One', 100);
  const p2 = makeDummyProject('p2', 'Two', 200);
  const p1Updated = makeDummyProject('p1', 'One Updated', 300);

  const list = upsertSavedProject([p2, p1], p1Updated);
  assert.equal(list.length, 2);
  assert.equal(list[0].id, 'p1');
  assert.equal(list[0].name, 'One Updated');
});
