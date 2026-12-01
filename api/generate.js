
export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({
      error: "Método no permitido."
    });
  }

  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    return res.status(500).json({
      error: "Falta configurar OPENAI_API_KEY en Vercel."
    });
  }

  const { idea, duration, style } = req.body || {};

  if (!idea || typeof idea !== "string") {
    return res.status(400).json({
      error: "Escribe el tema del video."
    });
  }

  try {
    const response = await fetch(
      "https://api.openai.com/v1/responses",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${apiKey}`
        },
        body: JSON.stringify({
          model: "gpt-6-luna",
          instructions: "Eres un guionista profesional de documentales educativos en español latinoamericano. Crea guiones claros, interesantes y correctos. Divide el video en escenas con duración, narración y descripción visual. Usa ilustraciones documentales sin personajes con rostros.",
          input: `Crea un video educativo sobre: ${idea}

Duración: ${duration || "1 minuto"}
Estilo: ${style || "Documental ilustrado"}

Organiza el resultado por escenas.
Incluye:
1. Tiempo de cada escena.
2. Narración completa.
3. Descripción de la ilustración.
4. Transiciones sugeridas.
5. Cierre educativo.`
        })
      }
    );

    const data = await response.json();

    if (!response.ok) {
      return res.status(response.status).json({
        error: data.error?.message || "Error de OpenAI."
      });
    }

    const script = (data.output || [])
      .filter(item => item.type === "message")
      .flatMap(item => item.content || [])
      .filter(item => item.type === "output_text")
      .map(item => item.text)
      .join("\n");

    return res.status(200).json({
      script: script || "No se recibió un guion."
    });

  } catch (error) {
    return res.status(500).json({
      error: "Error al conectar con OpenAI."
    });
  }
}
