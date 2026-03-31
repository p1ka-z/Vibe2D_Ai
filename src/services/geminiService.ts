import { GoogleGenAI, Type } from "@google/genai";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export interface TwoDResult {
  date: string;
  s1100: string; // 11:00 AM
  s1201: string; // 12:01 PM
  s1500: string; // 03:00 PM
  s1630: string; // 04:30 PM
}

export async function getAIPredictions(history: TwoDResult[]) {
  const currentDateTime = new Date().toLocaleString('en-US', { timeZone: 'Asia/Yangon' });
  
  const prompt = `
    You are a world-class statistical analyst and expert in probability theory, specifically specializing in the Myanmar 2D lottery (which is derived from the Thai SET Index).
    Current Date and Time in Myanmar: ${currentDateTime}
    
    Historical Data (4 sessions per day: 11:00 AM, 12:01 PM, 03:00 PM, 04:30 PM):
    ${JSON.stringify(history.slice(0, 30))} // Providing more context (up to 30 entries)
    
    TASK:
    Perform a deep multi-layered analysis:
    1. **Frequency Analysis**: Identify "Hot" (frequent), "Cold" (rare), and "Overdue" numbers.
    2. **Digit Distribution**: Analyze the distribution of the first digit (0-9) and the second digit (0-9). Look for imbalances.
    3. **Sum of Digits (Total)**: Calculate the sum of the two digits for recent results and identify recurring totals or "missing" totals.
    4. **Pairing Patterns**: Identify common pairs (e.g., if 4 comes, does 7 often follow in the next session?).
    5. **Odd/Even & High/Low Analysis**: Check the balance of Odd/Even and High (5-9)/Low (0-4) combinations.
    6. **Thai SET Index Context**: Consider how the Thai SET Index typically behaves at different times of the day (Opening, Mid-day, Closing).
    
    PREDICTION:
    Predict the top 5 most statistically probable 2D numbers for the NEXT upcoming session.
    
    OUTPUT REQUIREMENTS (JSON):
    {
      "predictions": [
        { 
          "number": "string (00-99)", 
          "probability": "number (0-100)", 
          "reason": "string (Detailed statistical reasoning in Myanmar language, explaining the specific pattern identified)" 
        }
      ],
      "analysis": "string (A comprehensive summary of the identified trends, digit imbalances, and market behavior in Myanmar language)"
    }
    
    IMPORTANT: Your reasoning must be professional, avoiding generic guesses. Use terms like "Digit Pairing", "Frequency Gap", and "Market Trend".
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.1-pro-preview", // Switching to Pro for better reasoning and accuracy
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            predictions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  number: { type: Type.STRING },
                  probability: { type: Type.NUMBER },
                  reason: { type: Type.STRING }
                },
                required: ["number", "probability", "reason"]
              }
            },
            analysis: { type: Type.STRING }
          },
          required: ["predictions", "analysis"]
        }
      }
    });

    return JSON.parse(response.text);
  } catch (error) {
    console.error("AI Prediction Error:", error);
    return null;
  }
}
