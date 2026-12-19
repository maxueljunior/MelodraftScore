import sys, numpy as np, cv2
src, dst, ang = sys.argv[1], sys.argv[2], float(sys.argv[3])
im = cv2.imread(src, cv2.IMREAD_GRAYSCALE)
im = cv2.resize(im, None, fx=0.6, fy=0.6, interpolation=cv2.INTER_AREA)       # ~180 dpi
h, w = im.shape
M = cv2.getRotationMatrix2D((w/2, h/2), ang, 1.0); im = cv2.warpAffine(im, M, (w, h), borderValue=255)
src_pts = np.float32([[0,0],[w,0],[0,h],[w,h]]); d = 0.02
dst_pts = np.float32([[w*d,h*d*0.5],[w*(1-d*0.3),0],[0,h],[w*(1-d),h*(1-d*0.5)]])  # slight perspective
im = cv2.warpPerspective(im, cv2.getPerspectiveTransform(src_pts, dst_pts), (w, h), borderValue=255)
grad = np.tile(np.linspace(0.78, 1.0, w), (h,1))                                # uneven light
im = (im.astype(np.float32) * grad)
im = cv2.GaussianBlur(im, (3,3), 0.9) + np.random.default_rng(1).normal(0, 9, im.shape)
cv2.imwrite(dst, np.clip(im,0,255).astype(np.uint8), [cv2.IMWRITE_JPEG_QUALITY, 70])
