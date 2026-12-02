import type { AnnotationRecord, ImageRecord } from './types';
import { makeId } from './storage';

export const SAMPLE_NAME = 'sample-grid-1600x1000.png';

const SAMPLE_WIDTH = 1600;
const SAMPLE_HEIGHT = 1000;
const SAMPLE_COLORS = [
  '#e5484d',
  '#3b6cf6',
  '#8b5cf6',
  '#1c8b5a',
  '#ea580c',
];

function drawSampleImage(): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE_WIDTH;
  canvas.height = SAMPLE_HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('当前浏览器不支持 Canvas');

  context.fillStyle = '#f8fafc';
  context.fillRect(0, 0, SAMPLE_WIDTH, SAMPLE_HEIGHT);

  context.strokeStyle = '#dbe3ee';
  context.lineWidth = 1;
  for (let x = 0; x <= SAMPLE_WIDTH; x += 80) {
    context.beginPath();
    context.moveTo(x + 0.5, 0);
    context.lineTo(x + 0.5, SAMPLE_HEIGHT);
    context.stroke();
  }
  for (let y = 0; y <= SAMPLE_HEIGHT; y += 80) {
    context.beginPath();
    context.moveTo(0, y + 0.5);
    context.lineTo(SAMPLE_WIDTH, y + 0.5);
    context.stroke();
  }

  context.strokeStyle = '#a9b7cb';
  context.lineWidth = 2;
  for (let x = 0; x <= SAMPLE_WIDTH; x += 400) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, SAMPLE_HEIGHT);
    context.stroke();
  }
  for (let y = 0; y <= SAMPLE_HEIGHT; y += 400) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(SAMPLE_WIDTH, y);
    context.stroke();
  }

  const shapes = [
    { x: 120, y: 100, width: 230, height: 150, color: '#dc5458' },
    { x: 570, y: 110, width: 260, height: 210, color: '#456de0' },
    { x: 1100, y: 130, width: 220, height: 190, color: '#7957d5' },
    { x: 150, y: 470, width: 260, height: 230, color: '#e9772e' },
    { x: 600, y: 480, width: 240, height: 180, color: '#d7b5ea' },
    { x: 1080, y: 450, width: 280, height: 260, color: '#4ca17c' },
  ];

  for (const shape of shapes) {
    context.fillStyle = shape.color;
    context.fillRect(shape.x, shape.y, shape.width, shape.height);
    context.fillStyle = 'rgba(255, 255, 255, 0.18)';
    context.fillRect(
      shape.x + 16,
      shape.y + 16,
      shape.width - 32,
      shape.height - 32,
    );
  }

  context.fillStyle = '#334155';
  context.font = '600 30px system-ui, sans-serif';
  context.fillText('本地示例网格 · 1600 × 1000', 60, 55);

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('无法生成示例图片'));
    }, 'image/png');
  });
}

export async function createSample(): Promise<{
  image: ImageRecord;
  annotations: AnnotationRecord[];
}> {
  const now = Date.now();
  const imageId = makeId('img');
  const image: ImageRecord = {
    id: imageId,
    name: SAMPLE_NAME,
    width: SAMPLE_WIDTH,
    height: SAMPLE_HEIGHT,
    mime: 'image/png',
    blob: await drawSampleImage(),
    createdAt: now,
    lastOpenedAt: now,
  };

  const boxes = [
    { x: 100, y: 80, width: 280, height: 190 },
    { x: 540, y: 90, width: 320, height: 260 },
    { x: 1070, y: 105, width: 280, height: 240 },
    { x: 120, y: 440, width: 320, height: 300 },
    { x: 1050, y: 420, width: 340, height: 320 },
  ];

  const annotations = boxes.map((box, index): AnnotationRecord => ({
    id: makeId('ann'),
    imageId,
    label: `示例批注 ${index + 1}`,
    ...box,
    color: SAMPLE_COLORS[index % SAMPLE_COLORS.length],
    createdAt: now + index,
    updatedAt: now + index,
  }));

  return { image, annotations };
}
