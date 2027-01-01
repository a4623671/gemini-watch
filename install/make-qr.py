# Turns a package's public https address into a QR picture for Zepp's developer mode, then reads it back.
# usage: make-qr.py <https address> <caption> <output.png>      (needs opencv-python-headless and pillow)
import sys

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

address, caption, output = sys.argv[1:4]
assert address.startswith("https://")
link = "zpkd1://" + address[len("https://"):]

params = cv2.QRCodeEncoder_Params()
params.correction_level = cv2.QRCODE_ENCODER_CORRECT_LEVEL_M
code = Image.fromarray(cv2.QRCodeEncoder_create(params).encode(link))
scale = 760 // code.width
code = code.resize((code.width * scale, code.height * scale), Image.NEAREST)

picture = Image.new("RGB", (900, 1000), "white")
picture.paste(code.convert("RGB"), ((900 - code.width) // 2, 60))
font = ImageFont.truetype("/usr/share/fonts/truetype/wqy/wqy-zenhei.ttc", 44)
ImageDraw.Draw(picture).text((450, 920), caption, font=font, fill="black", anchor="mm")
picture.save(output)

for width in (900, 450):  # full size, and as small as a phone preview
    image = Image.open(output).convert("RGB")
    image = image.resize((width, image.height * width // image.width))
    read, _, _ = cv2.QRCodeDetector().detectAndDecode(np.array(image)[:, :, ::-1].copy())
    assert read == link, f"read back {read!r} at width {width}"
print("ok", read)
