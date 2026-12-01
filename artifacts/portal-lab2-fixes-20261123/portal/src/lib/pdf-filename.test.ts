import {expect,it} from 'vitest';
import {pdfFilename} from './pdf-filename';
it('usa filename del servidor',()=>expect(pdfFilename('inline; filename="FV-2026-001.pdf"')).toBe('FV-2026-001.pdf'));
it('prioriza filename UTF8 extendido y sanea separadores',()=>expect(pdfFilename("attachment; filename=backup.pdf; filename*=UTF-8''Nota%20M%C3%A9xico%2F001.pdf")).toBe('Nota México_001.pdf'));
it('no permite traversal ni controles',()=>expect(pdfFilename('attachment; filename="../../FV\\001.pdf"')).not.toMatch(/[\/\\\r\n]/));
it.each([null,'','inline',"inline; filename*=UTF-8''%ZZ.pdf",'inline; filename=""','inline; filename=".pdf"'])('sin nombre válido no inventa un folio (%s)',header=>expect(pdfFilename(header)).toBeNull());
it('no confunde parámetros desconocidos con filename',()=>expect(pdfFilename('inline; other="secret.pdf"')).toBeNull());
