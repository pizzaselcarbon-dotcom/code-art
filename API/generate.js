export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Método no permitido." });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return res.status(500).json({ error: "Falta configurar OPENAI_API_KEY en Vercel." });
  }

  const { idea, duration = "1 minuto", style = "Ilustraciones tipo documental" } = req.body || {};
  if (typeof idea !== "string" || !idea.trim()) {
    return res.status(400).json({ error: "Escribe el tema del video." });
  }
  if (idea.length > 1500) {
    return res.status(400).json({ error: "El tema es demasiado largo. Resume la idea en 1500 caracteres o menos." });
  }

  try {
    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: "gpt-6.2-luna",
        instructions: "Eres guionista de videos educativos en español latinoamericano. Escribe contenido claro, correcto y apto para público general. No inventes datos. Divide el guion en escenas con duración aproximada, narración y descripción visual. Mantén un estilo documental ilustrado, sin personajes con rostros cuando se solicite. Devuelve solo el guion organizado y una breve lista de escenas.",
        input: `Tema: ${idea.trim()}\nDuración total: ${duration}\nEstilo visual: ${style}\n\nCrea un guion que respete la duración indicada. Para cada escena incluye: tiempo aproximado, narración y descripción de la ilustración.`
      })
    });

    const data = await response.json();
    if (!response.ok) {
      const message = data?.error?.message || "OpenAI rechazó la solicitud.";
      return res.status(response.status).json({ error: message });
    }

    const script = (data.output || [])
      .filter(item => item.type === "message")
      .flatMap(item => item.content || [])
      .filter(item => item.type === "output_text")
      .map(item => item.text)
      .join("\n")
      .trim();

    if (!script) {
      return res.status(502).json({ error: "OpenAI respondió, pero no devolvió texto." });
    }
    return res.status(200).json({ script });
  } catch (error) {
    return res.status(500).json({ error: "Error al conectar con OpenAI. Intenta nuevamente." });
  }
}
