import sharp from 'sharp';
import { MAX_UPLOAD_BYTES, validateUpload } from './file-validation';

const file = (originalname: string, mimetype: string, buffer: Buffer) =>
  ({ originalname, mimetype, buffer, size: buffer.length }) as Express.Multer.File;

describe('validateUpload', () => {
  const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF');

  it('accepts a real PDF', async () => {
    const out = await validateUpload(file('scan.pdf', 'application/pdf', pdf), ['.pdf']);
    expect(out.contentType).toBe('application/pdf');
  });

  it('re-encodes images through sharp and rasterises SVG to PNG', async () => {
    const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#0f766e' } }).png().toBuffer();
    expect((await validateUpload(file('x.png', 'image/png', png), ['.png'])).ext).toBe('.png');
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script><rect width="10" height="10"/></svg>');
    const out = await validateUpload(file('sig.svg', 'image/svg+xml', svg), ['.svg']);
    expect(out.contentType).toBe('image/png');
    expect(out.buffer.subarray(1, 4).toString()).toBe('PNG');
  });

  it.each([
    ['executable renamed to pdf', file('report.pdf', 'application/pdf', Buffer.from('MZ\x90\x00rest'))],
    ['double extension', file('report.exe.pdf', 'application/pdf', pdf)],
    ['MIME mismatch', file('report.pdf', 'image/png', pdf)],
    ['wrong magic bytes', file('image.png', 'image/png', Buffer.from('not a png'))],
    ['PDF with JavaScript', file('evil.pdf', 'application/pdf', Buffer.from('%PDF-1.4 /JavaScript (app.alert(1))'))],
    ['disallowed type', file('notes.txt', 'text/plain', Buffer.from('hi'))],
  ])('rejects %s', async (_label, f) => {
    await expect(validateUpload(f, ['.pdf', '.png'])).rejects.toMatchObject({ code: 'FILE_REJECTED' });
  });

  it('rejects files over 20MB', async () => {
    const big = { ...file('big.pdf', 'application/pdf', pdf), size: MAX_UPLOAD_BYTES + 1 } as Express.Multer.File;
    await expect(validateUpload(big, ['.pdf'])).rejects.toMatchObject({ code: 'FILE_REJECTED' });
  });

  it('rejects a missing file', async () => {
    await expect(validateUpload(undefined, ['.pdf'])).rejects.toMatchObject({ code: 'FILE_REJECTED' });
  });
});
