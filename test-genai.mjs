import { GoogleGenAI } from '@google/genai';

async function run() {
  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    await ai.models.generateContent({
      model: 'gemini-this-model-does-not-exist',
      contents: ['hello'],
    });
  } catch (err) {
    console.log('STATUS:', err.status);
    console.log('MESSAGE:', err.message);
  }
}

run();
