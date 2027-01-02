// SPDX-License-Identifier: GPL-2.0-only
/*
 * Copyright (C) 2026 dere3046
 */

import type { ReactElement } from 'react';

const GODZILLA_ROWS = [
  '.............#..............',
  '............##..............',
  '...........###..............',
  '..........####.....######...',
  '.........####.....########..',
  '........#####....###..####..',
  '.......######....###..#####.',
  '......#######....##########.',
  '......#########..##########.',
  '.....#################......',
  '.....####################...',
  '......#################.....',
  '......################......',
  '......##################....',
  '.......###############......',
  '....################........',
  '..##################........',
  '.##################.........',
  '#####..###########..........',
  '####....##########..........',
  '###.....####..####..........',
  '........###...###...........',
  '.......####..#####..........'
];

const GODZILLA_RUN_B_ROWS = [
  ...GODZILLA_ROWS.slice(0, 20),
  '.......####....####.........',
  '......####......###.........',
  '.....#####.....#####........'
];

const CACTUS_ROWS = [
  '....###.....',
  '....###.....',
  '.#..###..#..',
  '.#..###..#..',
  '.#..###..#..',
  '.#..###..#..',
  '.#########..',
  '....###.....',
  '....###.....',
  '....###.....',
  '....###.....',
  '....###.....',
  '....###.....',
  '....###.....',
  '....###.....',
  '....###.....'
];

function pixelRuns(rows: string[]): ReactElement[] {
  const out: ReactElement[] = [];
  rows.forEach((row, y) => {
    let start = -1;
    let run = 0;
    for (let x = 0; x <= row.length; x++) {
      const on = row[x] === '#';
      if (on && start < 0) start = x;
      if (!on && start >= 0) {
        out.push(<rect key={`${y}-${run}`} x={start} y={y} width={x - start} height={1} />);
        run += 1;
        start = -1;
      }
    }
  });
  return out;
}

interface SpriteProps {
  rows: string[];
  width: number;
  className?: string;
  label?: string;
}

function PixelSprite({ rows, width, className, label }: SpriteProps) {
  const cols = rows[0].length;
  const height = Math.round((width * rows.length) / cols);
  return (
    <svg
      className={className}
      width={width}
      height={height}
      viewBox={`0 0 ${cols} ${rows.length}`}
      fill="currentColor"
      shapeRendering="crispEdges"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      {pixelRuns(rows)}
    </svg>
  );
}

export function RetroGodzilla(props: {
  width: number;
  className?: string;
  label?: string;
  running?: boolean;
}) {
  const { width, className, label, running } = props;
  const cols = GODZILLA_ROWS[0].length;
  const height = Math.round((width * GODZILLA_ROWS.length) / cols);
  return (
    <svg
      className={`retro-godzilla${running ? ' retro-running' : ''}${className ? ` ${className}` : ''}`}
      width={width}
      height={height}
      viewBox={`0 0 ${cols} ${GODZILLA_ROWS.length}`}
      fill="currentColor"
      shapeRendering="crispEdges"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <g className="retro-frame-a">{pixelRuns(GODZILLA_ROWS)}</g>
      {running && <g className="retro-frame-b">{pixelRuns(GODZILLA_RUN_B_ROWS)}</g>}
    </svg>
  );
}

export function RetroCactus(props: { width: number; className?: string; label?: string }) {
  return <PixelSprite rows={CACTUS_ROWS} {...props} />;
}

const WORDMARK_GLYPHS: Record<string, string[]> = {
  p: ['.....', '.....', '.####', '#...#', '#...#', '#...#', '.####', '#....'],
  h: ['#....', '#....', '####.', '#...#', '#...#', '#...#', '#...#'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  r: ['.....', '.....', '#.##.', '##..#', '#....', '#....', '#....'],
  o: ['.....', '.....', '.###.', '#...#', '#...#', '#...#', '.###.'],
  i: ['.#.', '...', '.#.', '.#.', '.#.', '.#.', '.#.'],
  d: ['....#', '....#', '.####', '#...#', '#...#', '#...#', '.####']
};

const WORDMARK_ROWS = (() => {
  const rows: string[] = [];
  const height = Object.values(WORDMARK_GLYPHS)[0].length;
  for (let r = 0; r < height; r++) {
    rows.push(
      'phDroid'
        .split('')
        .map((ch) => {
          const glyph = WORDMARK_GLYPHS[ch];
          const width = glyph[0].length;
          return (glyph[r] ?? '').padEnd(width, '.');
        })
        .join('.')
    );
  }
  return rows;
})();

export function PixelWordmark({ height = 16, className }: { height?: number; className?: string }) {
  const cols = WORDMARK_ROWS[0].length;
  const width = Math.round((height * cols) / WORDMARK_ROWS.length);
  return (
    <svg
      className={className}
      width={width}
      height={height}
      viewBox={`0 0 ${cols} ${WORDMARK_ROWS.length}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label="phDroid"
      focusable="false"
    >
      <defs>
        <linearGradient id="ph-wordmark-grad" x1="0" y1="0" x2="1" y2="0.9">
          <stop offset="0" style={{ stopColor: 'rgb(var(--mdui-color-primary))' }} />
          <stop offset="1" style={{ stopColor: 'rgb(var(--mdui-color-tertiary))' }} />
        </linearGradient>
      </defs>
      <g fill="url(#ph-wordmark-grad)">{pixelRuns(WORDMARK_ROWS)}</g>
    </svg>
  );
}
