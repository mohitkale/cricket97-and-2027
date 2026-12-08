import { CanvasTexture, SRGBColorSpace } from 'three';

/** Front print dimensions in the fitted body's rest pose, in metres. */
export const SPONSOR_PRINT = { width: 0.37, height: 0.185, bottom: 1.169 };

let sponsor: CanvasTexture | undefined;

/** One original monogram and wordmark shared by every team. */
export function jerseySponsor() {
  if (sponsor) return sponsor;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ink = canvas.getContext('2d');
  if (!ink) throw new Error('Jersey sponsor requires Canvas 2D');

  ink.strokeStyle = '#112128';
  ink.fillStyle = '#fff5dc';
  ink.lineJoin = 'round';
  ink.lineCap = 'round';
  ink.beginPath();
  ink.moveTo(128, 4);
  ink.lineTo(157, 18);
  ink.lineTo(157, 49);
  ink.lineTo(128, 66);
  ink.lineTo(99, 49);
  ink.lineTo(99, 18);
  ink.closePath();
  ink.fill();
  ink.lineWidth = 4;
  ink.stroke();
  ink.beginPath();
  ink.moveTo(110, 44);
  ink.lineTo(110, 25);
  ink.lineTo(128, 39);
  ink.lineTo(146, 25);
  ink.lineTo(146, 44);
  ink.lineWidth = 6;
  ink.stroke();

  ink.font = '900 54px Arial, sans-serif';
  ink.textAlign = 'center';
  ink.textBaseline = 'middle';
  ink.lineWidth = 6;
  ink.strokeText('MOHIT', 128, 99, 242);
  ink.fillText('MOHIT', 128, 99, 242);
  sponsor = new CanvasTexture(canvas);
  sponsor.colorSpace = SRGBColorSpace;
  return sponsor;
}
