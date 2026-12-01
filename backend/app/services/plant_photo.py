from io import BytesIO

from fastapi import HTTPException, UploadFile
from PIL import Image, ImageOps
from starlette.concurrency import run_in_threadpool

MAX_BYTES = 5 * 1024 * 1024
MAX_PIXELS = 24_000_000
FORMATS = {"image/jpeg": "JPEG", "image/png": "PNG", "image/webp": "WEBP"}


async def validated_photo(upload: UploadFile) -> bytes:
    try:
        expected_format = FORMATS.get(upload.content_type)
        if not expected_format:
            raise HTTPException(415, "Choose a JPEG, PNG, or WebP photo.")
        data = await upload.read(MAX_BYTES + 1)
    except (OSError, ValueError) as exc:
        raise HTTPException(400, "Unable to read the selected photo.") from exc
    finally:
        await upload.close()

    if len(data) > MAX_BYTES:
        raise HTTPException(413, "Plant photos must be 5 MB or smaller.")
    return await run_in_threadpool(normalize_photo, data, expected_format)


def normalize_photo(data: bytes, expected_format: str) -> bytes:
    try:
        with Image.open(BytesIO(data), formats=list(FORMATS.values())) as source:
            if source.format != expected_format:
                raise HTTPException(415, "The file contents do not match the image type.")
            if source.width * source.height > MAX_PIXELS:
                raise HTTPException(413, "Plant photos must be 24 megapixels or smaller.")
            source.verify()

        with Image.open(BytesIO(data), formats=[expected_format]) as source:
            image = ImageOps.exif_transpose(source)
            image.thumbnail((2400, 2400))
            mode = "RGBA" if "A" in image.getbands() or "transparency" in image.info else "RGB"
            pixels = image.convert(mode)
            pixels.info.clear()
            output = BytesIO()
            pixels.save(output, format="WEBP", quality=88)
    except Image.DecompressionBombError as exc:
        raise HTTPException(413, "The image dimensions are too large.") from exc
    except (OSError, ValueError, SyntaxError) as exc:
        raise HTTPException(400, "The selected photo is empty, invalid, or corrupted.") from exc
    if output.tell() > MAX_BYTES:
        raise HTTPException(413, "The processed photo exceeds the 5 MB limit.")
    return output.getvalue()
