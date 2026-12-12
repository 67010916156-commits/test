export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const {
      apiKey,
      personImageBase64,
      personMimeType = "image/jpeg",
      garmentImageBase64,
      garmentMimeType = "image/jpeg",
      garmentName = "เสื้อกันหนาวแขนยาว",
      modelName = "gemini-2.5-flash-image"
    } = req.body || {};

    const finalApiKey = process.env.GEMINI_API_KEY || apiKey;
    if (!finalApiKey) {
      return res.status(400).json({
        error: "ไม่พบ GEMINI_API_KEY กรุณาตั้งค่าใน Vercel Environment Variables"
      });
    }

    if (!personImageBase64) {
      return res.status(400).json({
        error: "กรุณาอัปโหลดรูปภาพบุคคลก่อนทำการเจนภาพ"
      });
    }

    const promptText = [
      `Edit the first image so the person is naturally wearing "${garmentName}"${
        garmentImageBase64
          ? ", matching the exact design, color, pattern, and style of the garment in the second image"
          : ""
      }.`,
      "Strict preservation rules: keep the exact same person, face, facial features, expression, hair, pose, hands, accessories, background, camera framing, and lighting from the first image.",
      "Only replace the upper/outer clothing worn by the person so it fits their body and pose naturally with realistic fabric folds, texture, and lighting shadows.",
      "Do not paste a flat cutout or sticker over the person."
    ].join(" ");

    const parts = [
      { text: promptText },
      {
        inlineData: {
          mimeType: personMimeType,
          data: personImageBase64
        }
      }
    ];

    if (garmentImageBase64) {
      parts.push({
        inlineData: {
          mimeType: garmentMimeType,
          data: garmentImageBase64
        }
      });
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      modelName
    )}:generateContent?key=${encodeURIComponent(finalApiKey)}`;

    const geminiResponse = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          responseModalities: ["IMAGE", "TEXT"]
        }
      })
    });

    const data = await geminiResponse.json();

    if (!geminiResponse.ok) {
      return res.status(geminiResponse.status).json({
        error: data?.error?.message || "เรียกใช้งาน Gemini API ไม่สำเร็จ",
        details: data
      });
    }

    const responseParts = data?.candidates?.[0]?.content?.parts || [];
    const generatedImage = responseParts.find(
      (part) => part.inlineData && part.inlineData.data
    );

    if (!generatedImage) {
      return res.status(422).json({
        error: "Gemini ไม่ได้ส่งรูปภาพกลับมา ลองเปลี่ยนรูปหรือลองใหม่อีกครั้ง",
        details: data
      });
    }

    return res.status(200).json({
      imageBase64: generatedImage.inlineData.data,
      mimeType: generatedImage.inlineData.mimeType || "image/png"
    });
  } catch (error) {
    return res.status(500).json({
      error: error?.message || "เกิดข้อผิดพลาดระหว่างเชื่อมต่อ Gemini API"
    });
  }
}
