import unittest, io
from PIL import Image, ImageDraw
from visual_audit import audit_image

def png(im):
    b = io.BytesIO()
    im.save(b, format='PNG')
    return b.getvalue()

class VisualAuditTest(unittest.TestCase):
    def test_blank_rejected(self):
        _, result = audit_image(png(Image.new('RGB',(100,100))), {'roi':[0,0,.5,.5]})
        self.assertTrue(result['errors'])

    def test_focus_and_change(self):
        im = Image.new('RGB',(100,100))
        ImageDraw.Draw(im).rectangle((0,0,24,49), fill='white')
        spec = {'roi':[0,0,.5,.5], 'minChange':10}
        _, result = audit_image(png(im), spec, im.convert('L'))
        self.assertIn('Expected visual change missing', result['errors'])
        _, result = audit_image(png(im), spec, Image.new('L',im.size))
        self.assertFalse(result['errors'])

if __name__ == '__main__':
    unittest.main()
