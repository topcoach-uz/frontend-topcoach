import { describe, expect, it } from 'vitest';
import { normalizeUploadUrl } from './normalizeUploadUrl';

describe('normalizeUploadUrl', () => {
  it.each(['https://topcoach.uz', 'http://topcoach.uz', 'https://www.topcoach.uz'])(
    'migrates legacy uploads from %s without losing URL details',
    (origin) => {
      expect(normalizeUploadUrl(`${origin}/uploads/public/photo.JPG?v=2#image`, 'https://topcoachuni.com'))
        .toBe('https://topcoachuni.com/uploads/public/photo.JPG?v=2#image');
    },
  );

  it('uses production storage for legacy images on dev too', () => {
    expect(normalizeUploadUrl('https://topcoach.uz/uploads/public/photo.jpg', 'https://dev.topcoachuni.com'))
      .toBe('https://topcoachuni.com/uploads/public/photo.jpg');
  });

  it('resolves relative uploads and historical localhost URLs', () => {
    expect(normalizeUploadUrl('/uploads/public/photo.jpg', 'https://topcoachuni.com'))
      .toBe('https://topcoachuni.com/uploads/public/photo.jpg');
    expect(normalizeUploadUrl('http://localhost:3000/uploads/public/photo.jpg', 'https://topcoachuni.com'))
      .toBe('https://topcoachuni.com/uploads/public/photo.jpg');
  });

  it.each([
    'https://cdn.example.com/uploads/photo.jpg',
    'https://topcoach.uz/other/photo.jpg',
    'https://topcoach.uz.example.com/uploads/photo.jpg',
    'https://topcoachuni.com/uploads/public/photo.jpg',
    'http://localhost:3000/uploads/photo.jpg',
  ])('preserves unrelated URLs and local development: %s', (url) => {
    expect(normalizeUploadUrl(url, 'http://localhost:5173')).toBe(url);
  });
});
