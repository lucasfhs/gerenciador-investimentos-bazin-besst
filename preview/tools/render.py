#!/usr/bin/env python3
"""Monta as capturas reais (.capture/scenes.json + PNGs) em GIFs 1280×1000 a 25 fps.

Moldura, legendas, cursor, pulso de clique, transições e barras de progresso são editoriais;
o conteúdo de cada quadro é sempre uma captura real. Nenhum estado da aplicação é inventado
ou interpolado.
"""
import json
import os
from pathlib import Path
import subprocess
import tempfile

from PIL import Image, ImageColor, ImageDraw, ImageFilter, ImageFont

HERE = Path(__file__).resolve().parent
CAPTURE = HERE / ".capture"
DEST = HERE.parent
SIZE = (1280, 1000)
FPS = 25  # atrasos de GIF são em centésimos: 40 ms dá uma cadência exata em qualquer navegador.
FRAME_MS = 1000 // FPS
TRANSITION_FRAMES = 8
CURSOR_FRAMES = 12
MAX_BYTES = 10 * 1024 * 1024
GREEN = "#0cf574"
WHITE = "#f1f7f4"
MUTED = "#9baea6"
SECTIONS = ["visao", "oportunidades", "acao", "carteira", "investimentos",
            "aporte", "simulador", "calendario", "config"]
NAMES = ["Visão geral", "Oportunidades", "Ação", "Carteira", "Investimentos",
         "Aporte", "Simulador", "Calendário", "Configurações"]


def font(size, bold=False):
    override = os.environ.get("PREVIEW_FONT_BOLD" if bold else "PREVIEW_FONT")
    candidates = [
        override,
        f"/usr/share/fonts/google-noto/NotoSans-{'Bold' if bold else 'Regular'}.ttf",
        f"/usr/share/fonts/truetype/noto/NotoSans-{'Bold' if bold else 'Regular'}.ttf",
        f"/usr/share/fonts/truetype/dejavu/DejaVuSans{'-Bold' if bold else ''}.ttf",
        f"/usr/share/fonts/liberation-sans-fonts/LiberationSans-{'Bold' if bold else 'Regular'}.ttf",
    ]
    for candidate in candidates:
        if candidate and Path(candidate).exists():
            return ImageFont.truetype(candidate, size)
    raise RuntimeError("Instale Noto Sans ou defina PREVIEW_FONT e PREVIEW_FONT_BOLD.")


FONTS = {key: font(*value) for key, value in {
    "tag": (14, True), "title": (38, True), "body": (19, False),
    "tiny": (14, False), "nav": (14, True), "chrome": (13, False),
}.items()}


def background():
    image = Image.new("RGB", SIZE)
    draw = ImageDraw.Draw(image)
    for y in range(SIZE[1]):
        t = y / SIZE[1]
        draw.line((0, y, SIZE[0], y), fill=(round(11 - 4*t), round(27 - 12*t), round(23 - 9*t)))
    for x in range(0, SIZE[0], 48):
        draw.line((x, 0, x, 150), fill="#132b23")
    for y in range(0, 150, 48):
        draw.line((0, y, SIZE[0], y), fill="#132b23")
    draw.line((40, 150, 1240, 150), fill="#254438")
    return image


BG = background()


def nav_slot(section):
    step = 1200 // len(SECTIONS)
    return 40 + SECTIONS.index(section)*step, step - 14


def draw_pointer(image, pointer, pulse=0):
    if not pointer:
        return image
    x, y = 40 + pointer["x"], 204 + pointer["y"]
    if pulse:
        overlay = Image.new("RGBA", SIZE, (0, 0, 0, 0))
        ring = ImageDraw.Draw(overlay)
        radius = 10 + 20*pulse
        ring.ellipse((x-radius, y-radius, x+radius, y+radius),
                     fill=(12, 245, 116, round(60*(1-pulse))),
                     outline=(12, 245, 116, round(220*(1-pulse))), width=3)
        image = Image.alpha_composite(image.convert("RGBA"), overlay).convert("RGB")
    draw = ImageDraw.Draw(image)
    draw.polygon([(x, y), (x+2, y+24), (x+9, y+18), (x+15, y+30),
                  (x+21, y+27), (x+14, y+16), (x+24, y+15)],
                 fill=WHITE, outline="#0a1a12", width=2)
    return image


def compose(scene, series, progress, pointer=None, pulse=False):
    image = BG.copy()
    draw = ImageDraw.Draw(image)
    tag, title, description = scene["labels"]
    draw.rounded_rectangle((40, 24, 47, 44), radius=3, fill=GREEN)
    draw.text((59, 23), tag, font=FONTS["tag"], fill=GREEN)
    draw.text((40, 54), title, font=FONTS["title"], fill=WHITE)
    draw.text((42, 113), description, font=FONTS["body"], fill=MUTED)
    draw.rounded_rectangle((1050, 22, 1240, 50), radius=14, fill="#143a2a", outline="#26513b")
    draw.ellipse((1064, 32, 1072, 40), fill=GREEN)
    draw.text((1082, 25), "PREVIEW DO PROJETO", font=FONTS["tiny"], fill=WHITE)

    # Moldura de navegador editorial: endereço local real, não uma URL hospedada fictícia.
    shadow = Image.new("RGBA", SIZE, (0, 0, 0, 0))
    ImageDraw.Draw(shadow).rounded_rectangle((37, 173, 1243, 933), radius=16, fill=(0, 0, 0, 120))
    image = Image.alpha_composite(image.convert("RGBA"),
                                  shadow.filter(ImageFilter.GaussianBlur(9))).convert("RGB")
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((39, 167, 1241, 925), radius=12, fill="#1c2c27", outline="#365045", width=1)
    for x, color in [(59, "#fb7771"), (79, "#f2c765"), (99, "#62d79b")]:
        draw.ellipse((x, 181, x+9, 190), fill=color)
    draw.rounded_rectangle((350, 175, 930, 197), radius=5, fill="#10231b")
    draw.text((370, 175), f"localhost   /   investimentos   {scene['route']}", font=FONTS["chrome"], fill=MUTED)
    draw.text((1104, 175), "EXECUÇÃO LOCAL", font=FONTS["chrome"], fill=MUTED)
    with Image.open(CAPTURE / scene["image"]) as screenshot:
        image.paste(screenshot.convert("RGB"), (40, 204))

    image = draw_pointer(image, pointer, 0.5 if pulse else 0)

    draw = ImageDraw.Draw(image)
    draw.text((42, 937), scene["note"], font=FONTS["tiny"], fill=MUTED)
    series_width = draw.textlength(series, font=FONTS["tiny"])
    draw.text((1238-series_width, 937), series, font=FONTS["tiny"], fill=MUTED)
    for section, name in zip(SECTIONS, NAMES):
        x, width = nav_slot(section)
        active = section == scene["section"]
        draw.rounded_rectangle((x, 976, x+width, 979), radius=1, fill="#234234")
        if active:
            draw.rounded_rectangle((x, 976, x+max(2, int(width*progress)), 979), radius=1, fill=GREEN)
        draw.text((x, 956), name, font=FONTS["nav"], fill=GREEN if active else "#657e70")
    return image


def shared_palette(scenes, series):
    samples = Image.new("RGB", (320*4, 250*((len(scenes)+3)//4)))
    for i, scene in enumerate(scenes):
        frame = compose(scene, series, 0)
        samples.paste(frame.resize((320, 250)), ((i % 4)*320, (i//4)*250))
    # As cores da moldura editorial (verde de destaque, barras, textos) ocupam traços finos que
    # somem na amostra reduzida; sem entradas próprias, o verde vira um menta desbotado.
    fixed = [GREEN, WHITE, MUTED, "#657e70", "#234234", "#143a2a", "#26513b",
             "#fb7771", "#f2c765", "#62d79b"]
    fixed_rgb = [channel for color in fixed for channel in ImageColor.getrgb(color)]
    base_colors = 255 - 24 - len(fixed)
    base_palette = samples.quantize(colors=base_colors, method=Image.Quantize.MEDIANCUT)
    # Áreas grandes escuras/verdes não podem expulsar detalhes pequenos de alta crominância
    # (azul do perfil, laranja e vermelho dos sinais): reserva entradas para esses acentos.
    accents = []
    for count, color in samples.getcolors(samples.width*samples.height):
        r, g, b = color
        if max(color)-min(color) > 60 and not (g > r and g > b*1.3):
            accents.extend([color] * min(count, 1000))
    accent_sample = Image.new("RGB", (max(1, len(accents)), 1))
    if accents:
        accent_sample.putdata(accents)
    accent_palette = accent_sample.quantize(colors=24)
    palette = Image.new("P", (1, 1))
    palette.putpalette(base_palette.getpalette()[:base_colors*3] + accent_palette.getpalette()[:24*3]
                       + fixed_rgb + [0, 0, 0])
    return palette


def timeline_frames(scenes, series):
    """Um quadro a cada 40 ms: cursor, dissolve, pulso e progresso animados sobre capturas reais."""
    counts = []
    elapsed = 0
    assigned = 0
    for scene in scenes:
        elapsed += scene["seconds"]
        end = round(elapsed*FPS)
        counts.append(max(1, end-assigned))
        assigned += counts[-1]
    totals = {}
    for scene, count in zip(scenes, counts):
        totals[scene["section"]] = totals.get(scene["section"], 0) + count

    previous = previous_plate = previous_frame = None
    section_elapsed = 0
    for scene, count in zip(scenes, counts):
        changed = previous and previous["section"] != scene["section"]
        if changed:
            section_elapsed = 0
        plate = compose(scene, series, 0)
        pointer = scene["pointer"]
        old_pointer = previous["pointer"] if previous and not changed else None
        x, width = nav_slot(scene["section"])
        dissolve = min(TRANSITION_FRAMES, count) if changed else 0
        travel = min(CURSOR_FRAMES, max(1, count//2))
        for index in range(count):
            frame = plate.copy()
            progress = (section_elapsed+index+1)/totals[scene["section"]]
            ImageDraw.Draw(frame).rounded_rectangle(
                (x, 976, x+max(2, round(width*progress)), 979), radius=1, fill=GREEN)
            cursor = pointer
            moving = old_pointer and pointer and (old_pointer["x"], old_pointer["y"]) != (pointer["x"], pointer["y"])
            if moving and index < travel:
                t = (index+1)/travel
                ease = t*t*(3-2*t)
                cursor = {key: old_pointer[key]+(pointer[key]-old_pointer[key])*ease for key in ("x", "y")}
                # O cursor chega ao alvo antes de o resultado capturado aparecer.
                if pointer.get("clicked") and index < travel-1:
                    frame.paste(previous_plate.crop((40, 204, 1240, 924)), (40, 204))
            pulse = 0
            start = travel if moving else 0
            if pointer and pointer.get("clicked") and start <= index < start+10:
                pulse = (index-start+1)/11
            frame = draw_pointer(frame, cursor, pulse)
            if dissolve and index < dissolve:
                t = (index+1)/dissolve
                frame = Image.blend(previous_frame, frame, t*t*(3-2*t))
            yield frame
        section_elapsed += count
        previous, previous_plate, previous_frame = scene, plate, frame


def render(name, scenes, series):
    if not scenes:
        raise ValueError(f"Nenhuma cena para {name}")
    target = DEST / name
    # Quadros vão direto para um intermediário sem perdas; centenas de quadros RGB em memória
    # consumiriam gigabytes.
    with tempfile.TemporaryDirectory(prefix="render-", dir=CAPTURE) as temporary:
        temporary = Path(temporary)
        movie = temporary / "motion.mkv"
        palette_path = temporary / "palette.png"
        palette = shared_palette(scenes, series)
        palette_image = Image.new("P", (16, 16))
        palette_image.putpalette(palette.getpalette())
        palette_image.putdata(range(256))
        palette_image.convert("RGB").save(palette_path)
        command = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
                   "-f", "rawvideo", "-pixel_format", "rgb24",
                   "-video_size", f"{SIZE[0]}x{SIZE[1]}", "-framerate", str(FPS),
                   "-i", "pipe:0", "-an", "-c:v", "ffv1", "-threads", "2", str(movie)]
        encoder = subprocess.Popen(command, stdin=subprocess.PIPE)
        rendered = 0
        try:
            for frame in timeline_frames(scenes, series):
                encoder.stdin.write(frame.tobytes())
                rendered += 1
        finally:
            encoder.stdin.close()
            code = encoder.wait()
        if code:
            raise subprocess.CalledProcessError(code, command)
        encoded = temporary / name
        subprocess.run([
            "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
            "-i", str(movie), "-i", str(palette_path),
            "-filter_complex", "[0:v][1:v]paletteuse=dither=none:diff_mode=rectangle",
            "-c:v", "gif", "-gifflags", "+transdiff", "-r", str(FPS),
            "-fps_mode", "cfr", "-loop", "0", str(encoded),
        ], check=True)
        validate_gif(encoded, rendered)  # valida antes de substituir o GIF existente
        target.write_bytes(encoded.read_bytes())
    return validate_gif(target, rendered, report=True)


def validate_gif(target, expected_frames, report=False):
    with Image.open(target) as gif:
        delays = []
        for i in range(gif.n_frames):
            gif.seek(i)
            gif.load()
            delays.append(gif.info.get("duration", 0))
        assert gif.info.get("loop") == 0
        assert gif.size == SIZE and gif.n_frames == expected_frames
        assert set(delays) == {FRAME_MS}, f"Cadência irregular em {target.name}: {set(delays)}"
    assert target.stat().st_size < MAX_BYTES, f"{target.name} passa de 10 MiB."
    duration = sum(delays)/1000
    if report:
        print(f"{target.name}: {duration:.2f}s, {expected_frames} frames, {FPS} fps, "
              f"{target.stat().st_size/1024/1024:.2f} MiB", flush=True)
    return {"file": target.name, "duration_seconds": duration, "frames": expected_frames,
            "fps": FPS, "frame_delay_ms": FRAME_MS, "loop": 0, "bytes": target.stat().st_size,
            "width": SIZE[0], "height": SIZE[1]}


def pick(scenes, sections, factor):
    return [dict(scene, seconds=scene["seconds"]*factor) for scene in scenes if scene["section"] in sections]


def main():
    scenes = json.loads((CAPTURE / "scenes.json").read_text())
    result = []
    # A visão geral usa só as capturas principais e corre um pouco mais rápido.
    overview = [dict(scene, seconds=scene["seconds"]*0.85) for scene in scenes if scene.get("overview", True)]
    result.append(render("gerenciador-demo.gif", overview, "VISÃO GERAL"))
    result.append(render("gerenciador-analise.gif", pick(scenes, {"oportunidades", "acao"}, 1.1), "ANÁLISE DE AÇÕES"))
    result.append(render("gerenciador-carteira.gif", pick(scenes, {"carteira", "investimentos", "aporte"}, 1.1), "CARTEIRA & APORTE"))
    result.append(render("gerenciador-planejamento.gif", pick(scenes, {"simulador", "calendario", "config"}, 1.1), "PLANEJAMENTO"))
    # Folha de contato para revisão visual (não vai para o repositório).
    reviewed = [section for section in SECTIONS if any(s["section"] == section for s in scenes)]
    review = Image.new("RGB", (1280, 500*((len(reviewed)+1)//2)), "#07130e")
    for i, section in enumerate(reviewed):
        scene = [s for s in scenes if s["section"] == section][-1]
        review.paste(compose(scene, "REVISÃO", 1, scene["pointer"]).resize((640, 500)), ((i % 2)*640, (i//2)*500))
    review.save(CAPTURE / "review.jpg", quality=95)
    (CAPTURE / "render-validation.json").write_text(json.dumps(result, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
