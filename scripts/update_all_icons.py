import os
from PIL import Image, ImageDraw

ROOT_DIR = r"d:\New Meesent"
SRC_IMAGE_PATH = os.path.join(ROOT_DIR, "assets", "main logo.png")
if not os.path.exists(SRC_IMAGE_PATH):
    SRC_IMAGE_PATH = os.path.join(ROOT_DIR, "assets", "Meesent App logo .png")

def inspect_and_update():
    src_img = Image.open(SRC_IMAGE_PATH).convert("RGBA")
    print(f"Source image loaded: {SRC_IMAGE_PATH}, size: {src_img.size}")

    # For launcher icons: zoom into the logo by scaling it 20% larger than the icon
    # and center-cropping, so it appears bigger on the phone home screen
    zoom_factor = 1.20  # 20% zoom in — logo fills more of the icon
    print(f"Using zoom factor {zoom_factor} for launcher icons")

    # 1. Update root assets
    assets_targets = [
        os.path.join(ROOT_DIR, "assets", "App Icon All.png"),
        os.path.join(ROOT_DIR, "assets", "App_Icon.png"),
        os.path.join(ROOT_DIR, "assets", "Meesent App logo .png"),
    ]
    for target in assets_targets:
        src_img.save(target, format="PNG")
        print(f"Updated asset: {target}")

    # 2. Update Web images and public favicon
    web_targets = [
        os.path.join(ROOT_DIR, "Web", "src", "images", "App Icon All.png"),
        os.path.join(ROOT_DIR, "Web", "src", "images", "Meesent App logo .png"),
        os.path.join(ROOT_DIR, "Web", "public", "favicon.png"),
    ]
    for target in web_targets:
        os.makedirs(os.path.dirname(target), exist_ok=True)
        src_img.save(target, format="PNG")
        print(f"Updated web image: {target}")

    # 3. Android mipmap densities and dimensions
    mipmap_configs = {
        "mipmap-mdpi": {"launcher": (48, 48), "foreground": (108, 108)},
        "mipmap-hdpi": {"launcher": (72, 72), "foreground": (162, 162)},
        "mipmap-xhdpi": {"launcher": (96, 96), "foreground": (216, 216)},
        "mipmap-xxhdpi": {"launcher": (144, 144), "foreground": (324, 324)},
        "mipmap-xxxhdpi": {"launcher": (192, 192), "foreground": (432, 432)},
    }

    res_dir = os.path.join(ROOT_DIR, "android", "app", "src", "main", "res")

    for density, sizes in mipmap_configs.items():
        density_dir = os.path.join(res_dir, density)
        if not os.path.exists(density_dir):
            continue

        l_w, l_h = sizes["launcher"]
        fg_w, fg_h = sizes["foreground"]

        # ic_launcher.webp — zoom in so logo appears bigger on home screen
        zoomed_w = int(l_w * zoom_factor)
        zoomed_h = int(l_h * zoom_factor)
        launcher_big = src_img.resize((zoomed_w, zoomed_h), Image.Resampling.LANCZOS)
        # Center crop to target size
        crop_x = (zoomed_w - l_w) // 2
        crop_y = (zoomed_h - l_h) // 2
        launcher_img = launcher_big.crop((crop_x, crop_y, crop_x + l_w, crop_y + l_h))
        launcher_path = os.path.join(density_dir, "ic_launcher.webp")
        launcher_img.save(launcher_path, format="WEBP")
        print(f"Saved: {launcher_path} ({l_w}x{l_h}) zoomed {zoom_factor}x")

        # ic_launcher_round.webp (zoomed + circular mask)
        round_big = src_img.resize((zoomed_w, zoomed_h), Image.Resampling.LANCZOS)
        round_cropped = round_big.crop((crop_x, crop_y, crop_x + l_w, crop_y + l_h))
        mask = Image.new("L", (l_w, l_h), 0)
        draw = ImageDraw.Draw(mask)
        draw.ellipse((0, 0, l_w, l_h), fill=255)
        round_img = Image.new("RGBA", (l_w, l_h), (255, 255, 255, 0))
        round_img.paste(round_cropped, (0, 0), mask=mask)
        round_path = os.path.join(density_dir, "ic_launcher_round.webp")
        round_img.save(round_path, format="WEBP")
        print(f"Saved: {round_path} ({l_w}x{l_h}) zoomed {zoom_factor}x")

        # ic_launcher_foreground.webp — zoomed in
        existing_fg = os.path.join(density_dir, "ic_launcher_foreground.webp")
        if os.path.exists(existing_fg):
            with Image.open(existing_fg) as ex_fg:
                actual_fg_w, actual_fg_h = ex_fg.size
        else:
            actual_fg_w, actual_fg_h = fg_w, fg_h

        fg_zoomed_w = int(actual_fg_w * zoom_factor)
        fg_zoomed_h = int(actual_fg_h * zoom_factor)
        fg_big = src_img.resize((fg_zoomed_w, fg_zoomed_h), Image.Resampling.LANCZOS)
        fg_crop_x = (fg_zoomed_w - actual_fg_w) // 2
        fg_crop_y = (fg_zoomed_h - actual_fg_h) // 2
        fg_img = fg_big.crop((fg_crop_x, fg_crop_y, fg_crop_x + actual_fg_w, fg_crop_y + actual_fg_h))
        fg_img.save(existing_fg, format="WEBP")
        print(f"Saved: {existing_fg} ({actual_fg_w}x{actual_fg_h}) zoomed {zoom_factor}x")

    # 4. Android splashscreen_logo.png in drawable-*dpi
    drawable_dirs = [
        "drawable-mdpi",
        "drawable-hdpi",
        "drawable-xhdpi",
        "drawable-xxhdpi",
        "drawable-xxxhdpi",
    ]
    for d_dir in drawable_dirs:
        target_path = os.path.join(res_dir, d_dir, "splashscreen_logo.png")
        if os.path.exists(target_path):
            with Image.open(target_path) as ex_splash:
                w, h = ex_splash.size
            splash_resized = src_img.resize((w, h), Image.Resampling.LANCZOS)
            splash_resized.save(target_path, format="PNG")
            print(f"Saved splash: {target_path} ({w}x{h})")

    print("\nAll icons updated successfully!")

if __name__ == "__main__":
    inspect_and_update()
