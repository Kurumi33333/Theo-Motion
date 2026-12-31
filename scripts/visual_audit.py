"""Pixel-based checks for declared visual checkpoints. Requires human aesthetic review."""
from PIL import Image, ImageChops, ImageStat
import io

def audit_image(data, checkpoint, previous=None):
    im = Image.open(io.BytesIO(data)).convert('L')
    w, h = im.size
    x, y, rw, rh = checkpoint['roi']
    box = (round(x*w), round(y*h), round((x+rw)*w), round((y+rh)*h))
    if box[2] <= box[0] or box[3] <= box[1]:
        raise ValueError('Checkpoint ROI has no pixels')
    crop = im.crop(box)
    contrast = ImageStat.Stat(crop).stddev[0]
    # Compare local contrast with the full frame as a simple focus proxy.
    global_contrast = ImageStat.Stat(im).stddev[0]
    ratio = contrast / max(global_contrast, 1)
    errors = []
    if contrast < checkpoint.get('minContrast', 12):
        errors.append('ROI contrast too low')
    if ratio < checkpoint.get('minFocusRatio', 1.0):
        errors.append('ROI contrast below focus threshold')
    if checkpoint.get('minChange') is not None:
        if previous is None or previous.size != im.size:
            errors.append('Previous frame required for change check')
        else:
            delta = ImageStat.Stat(ImageChops.difference(crop, previous.crop(box))).mean[0]
            if delta < checkpoint['minChange']:
                errors.append('Expected visual change missing')
    return im, {'contrast': contrast, 'focus_ratio': ratio, 'errors': errors}
