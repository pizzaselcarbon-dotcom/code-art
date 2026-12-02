
const premium = require('../premium.cjs');
const crypto = require('node:crypto');

function wav(pcm) {
    const h = Buffer.alloc(44);
    h.write('RIFF');
    h.writeUInt32LE(pcm.length + 36, 4);
    h.write('WAVEfmt ', 8);
    h.writeUInt32LE(16, 16);
    h.writeUInt16LE(1, 20);
    h.writeUInt16LE(1, 22);
    h.writeUInt32LE(24000, 24);
    h.writeUInt32LE(48000, 28);
    h.writeUInt16LE(2, 32);
    h.writeUInt16LE(16, 34);
    h.write('data', 36);
    h.writeUInt32LE(pcm.length, 40);
    return Buffer.concat([h, pcm]);
}

module.exports = async (req, res) => {
    if (req.method !== 'POST') {
        return res.status(405).end();
    }

    const b = req.body || {};

    const hash = s => crypto
        .createHash('sha256')
        .update(String(s || ''))
        .digest();

    if (
        !process.env.CODE_ART_PASSWORD ||
        !crypto.timingSafeEqual(
            hash(b.access),
            hash(process.env.CODE_ART_PASSWORD)
        )
    ) {
        return res.status(403).json({
            error: 'Configura o introduce la clave CODE_ART_PASSWORD.'
        });
    }

    if (b.mode === 'premium') {
        return premium(req, res);
    }

    if (b.mode !== 'free') {
        return res.status(400).json({
            error: 'Modo inválido'
        });
    }

    if (!process.env.GEMINI_API_KEY) {
        return res.status(400).json({
            error: 'Falta GEMINI_API_KEY en Vercel.'
        });
    }

    async function gem(model, prompt, config) {
        const r = await fetch(
            'https://generativelanguage.googleapis.com/v1beta/models/' +
            model + ':generateContent',
            {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-goog-api-key': process.env.GEMINI_API_KEY
                },
                body: JSON.stringify({
                    contents: [
                        {
                            parts: [{ text: prompt }]
                        }
                    ],
                    generationConfig: config
                })
            }
        );

        const j = await r.json();

        if (!r.ok) {
            throw Error(
                j.error?.message || 'Gemini no disponible'
            );
        }

        const parts = j.candidates?.[0]?.content?.parts;

        if (!parts) {
            throw Error('Gemini no devolvió contenido');
        }

        return parts;
    }

    const model =
        process.env.GEMINI_MODEL ||
        'gemini-3.5-flash-lite';

    const str = (v, n = 1500) =>
        String(v || '').slice(0, n);

    async function json(p) {
        const parts = await gem(model, p, {
            responseMimeType: 'application/json',
            maxOutputTokens: 8192
        });

        return JSON.parse(
            parts
                .filter(x => !x.thought)
                .map(x => x.text || '')
                .join('')
        );
    }

    try {

        // GENERAR GUION

        if (b.action === 'script') {

            const n =
                b.seconds === 30 ? 3 :
                b.seconds === 90 ? 9 : 6;

            const d = await json(`
                Guion educativo español latino sobre
                ${str(b.topic, 500)}.

                Da JSON {
                    visualGuide,
                    scenes: [{
                        title,
                        narration,
                        image,
                        background,
                        foreground,
                        motion
                    }]
                }

                Exactamente ${n} escenas.
                Narración 20 palabras por escena.

                Describe dibujos vectoriales editoriales
                detallados, sin caras, contornos definidos,
                colores coherentes.

                background es escenario completo sin protagonista,
                foreground es protagonista aislado;

                motion uno de grow, drop, pop, slide, sway.

                Estilo ${str(b.style, 30)}.
            `);

            if (
                d.scenes?.length !== n ||
                d.scenes.some(
                    s => typeof s.narration !== 'string' ||
                    !s.image
                )
            ) {
                throw Error('Guion inválido');
            }

            return res.json(d);
        }

        // GENERAR ILUSTRACIONES SVG

        if (b.action === 'image') {

            if (!['vector', 'caricatura'].includes(b.style)) {
                throw Error(
                    'Modo gratuito solo admite ilustraciones 2D y caricatura.'
                );
            }

            const fg = b.layer === 'foreground';

            const dim =
                fg || b.format === 'square'
                    ? '720 720'
                    : b.format === 'vertical'
                        ? '720 1280'
                        : '1280 720';

            const prompt = `
                Crea una ilustración SVG profesional,
                detallada, editorial educativa, con formas
                orgánicas, curvas Bézier, contornos,
                profundidad y colores armoniosos.

                Descripción: ${str(b.scene)}.

                Guía estética: ${str(b.visualGuide, 600)}.

                ViewBox 0 0 ${dim}.

                ${
                    fg
                        ? 'Fondo transparente, objeto centrado, margen.'
                        : 'Fondo completo, deja lugar para títulos y subtítulos.'
                }

                Sin texto ni rostros.

                Solo SVG autónomo estático, sin enlaces,
                sin imágenes externas, sin scripts,
                sin foreignObject, sin CSS.

                Devuelve JSON {
                    svg: "<svg ...>...</svg>"
                }.

                Usa xmlns="http://www.w3.org/2000/svg".
            `;

            let svg;
            let reason;

            for (let attempt = 0; attempt < 3; attempt++) {

                try {

                    const d = await json(
                        prompt + `
                        Usa únicamente svg, g, path,
                        rect, circle, ellipse, polygon,
                        polyline, line.

                        No uses defs, gradients, filtros,
                        use, href, style, url(), ni
                        atributos de eventos.

                        Máximo 35 elementos.
                        Cierra todas las etiquetas.

                        ${
                            attempt
                                ? 'Respuesta anterior inválida. Simplifica y devuelve JSON completo.'
                                : ''
                        }
                    `);

                    svg = typeof d.svg === 'string'
                        ? d.svg
                            .trim()
                            .replace(/^```(?:svg|xml)?\s*/i, '')
                            .replace(/\s*```$/, '')
                            .replace(/^<\?xml[^?]*\?>\s*/i, '')
                            .trim()
                        : null;

                    if (
                        typeof svg !== 'string' ||
                        svg.length > 180000 ||
                        !/^<svg\s/i.test(svg.trim()) ||
                        !/<\/svg>\s*$/.test(svg) ||
                        /<!|<\?|<\/?(?:script|foreignobject|image|use|a|style|animate\w*|set)\b|\bon\w+\s*=|\b(?:href|src)\s*=|url\s*\(\s*(?!['"]?#)/i.test(svg)
                    ) {
                        throw Error(
                            'SVG rechazado por formato o seguridad'
                        );
                    }

                    reason = null;
                    break;

                } catch (e) {

                    reason = e;

                    if (
                        /quota|429|rate limit|API key|no longer available/i
                            .test(e.message)
                    ) {
                        throw e;
                    }
                }
            }

            if (reason) {
                throw Error(
                    'No se pudo generar una ilustración SVG válida tras tres intentos: ' +
                    reason.message
                );
            }

            return res.json({
                image: Buffer.from(svg).toString('base64'),
                mime: 'image/svg+xml'
            });
        }

        // GENERAR VOZ DEL NARRADOR

        if (b.action === 'audio') {

            const voice = [
                'Kore',
                'Puck',
                'Charon',
                'Aoede',
                'Zephyr',
                'Sulafat'
            ].includes(b.voice)
                ? b.voice
                : 'Kore';

            const parts = await gem(
                process.env.GEMINI_TTS_MODEL ||
                'gemini-2.5-flash-preview-tts',

                `Lee exactamente el texto siguiente
                en español latinoamericano,
                tono ${str(b.tone, 25)},
                velocidad ${
                    b.speed === 0.85
                        ? 'lenta'
                        : b.speed === 1.15
                            ? 'rápida'
                            : 'normal'
                }.

                Texto: ${str(b.scene, 600)}`,

                {
                    responseModalities: ['AUDIO'],
                    speechConfig: {
                        voiceConfig: {
                            prebuiltVoiceConfig: {
                                voiceName: voice
                            }
                        }
                    }
                }
            );

            const audio = parts.find(
                p => p.inlineData?.data
            )?.inlineData;

            if (!audio) {
                throw Error('No se recibió voz');
            }

            const pcm = Buffer.from(
                audio.data,
                'base64'
            );

            res.setHeader(
                'Content-Type',
                'audio/wav'
            );

            return res.send(wav(pcm));
        }

        return res.status(400).json({
            error: 'Acción inválida'
        });

    } catch (e) {

        return res.status(502).json({
            error: e.message
        });
    }
};
