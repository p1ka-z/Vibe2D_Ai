import { GoogleGenAI, Type } from "@google/genai";
import { format } from 'date-fns';

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

export interface TwoDResult {
  date: string;
  s1100: string; // 11:00 AM
  s1201: string; // 12:01 PM
  s1500: string; // 03:00 PM
  s1630: string; // 04:30 PM
  liveTwod?: string; // Optional live number
}

export interface PredictionResult {
  number: string;
  probability: number;
  reason: string;
}

export interface AIPredictionResponse {
  predictions: PredictionResult[];
  analysis: string;
  targetSession: string; // e.g., "11:00 AM", "12:01 PM", etc.
}

export async function getDailyOverallPrediction(history: TwoDResult[], predictionHistory: any[] = []) {
  const currentDateTime = new Date().toLocaleString('en-US', { timeZone: 'Asia/Yangon' });
  const dateStr = format(new Date(), 'yyyy-MM-dd');
  
  const prompt = `
    You are a world-class statistical analyst specializing in the Myanmar 2D lottery.
    Current Date: ${dateStr}
    Current Time: ${currentDateTime}
    
    Historical Data (Actual Results, ignore '--' values):
    ${JSON.stringify(history.slice(0, 30))}

    AI's Past Predictions & Accuracy Context:
    ${JSON.stringify(predictionHistory.slice(0, 10))}
    
    TASK:
    Provide a "Daily Overall Forecast" for the ENTIRE day of ${dateStr}. 
    This forecast should identify the strongest numbers that have the highest probability of appearing in ANY of the 4 sessions today.
    
    You MUST combine the Historical Data with the AI's Past Predictions to identify recurring patterns, missed opportunities, and high-probability "hot" numbers for the day.
    
    OUTPUT REQUIREMENTS (JSON):
    {
      "predictions": [
        { 
          "number": "string (00-99)", 
          "probability": "number (0-100)", 
          "reason": "string (Statistical reasoning in Myanmar language for why this number is strong for the whole day, referencing both history and AI trends)" 
        }
      ],
      "analysis": "string (A summary of the day's overall trend and expected behavior in Myanmar language, explaining how history and AI predictions were combined)"
    }
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.1-pro-preview",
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
    console.error("Daily Prediction Error:", error);
    return null;
  }
}

export async function getAIPredictions(history: TwoDResult[], predictionHistory: any[] = []) {
  const currentDateTime = new Date().toLocaleString('en-US', { timeZone: 'Asia/Yangon' });
  
  const prompt = `
    You are a world-class statistical analyst and expert in probability theory, specifically specializing in the Myanmar 2D lottery (which is derived from the Thai SET Index).
    Current Date and Time in Myanmar: ${currentDateTime}
    
    Historical Data (4 sessions per day: 11:00 AM, 12:01 PM, 03:00 PM, 04:30 PM, ignore '--' values):
    ${JSON.stringify(history.slice(0, 30))}
    
    AI Prediction Performance History (Feedback Loop):
    ${JSON.stringify(predictionHistory.slice(0, 10))}
    
    TASK:
    Perform a deep multi-layered analysis:
    1. **Feedback Loop**: Review your previous predictions and their outcomes. If you missed, identify why (e.g., "Overdue number finally came", "Digit imbalance corrected").
    2. **Frequency Analysis**: Identify "Hot" (frequent), "Cold" (rare), and "Overdue" numbers.
    3. **Digit Distribution**: Analyze the distribution of the first digit (0-9) and the second digit (0-9). Look for imbalances.
    4. **Sum of Digits (Total)**: Calculate the sum of the two digits for recent results and identify recurring totals or "missing" totals.
    5. **Pairing Patterns**: Identify common pairs (e.g., if 4 comes, does 7 often follow in the next session?).
    6. **Odd/Even & High/Low Analysis**: Check the balance of Odd/Even and High (5-9)/Low (0-4) combinations.
    7. **Thai SET Index Context**: Consider how the Thai SET Index typically behaves at different times of the day (Opening, Mid-day, Closing).
    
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
      "analysis": "string (A comprehensive summary of the identified trends, digit imbalances, and market behavior in Myanmar language)",
      "targetSession": "string (The specific session time you are predicting for, e.g., '11:00 AM')"
    }
    
    IMPORTANT: Your reasoning must be professional, avoiding generic guesses. Use terms like "Digit Pairing", "Frequency Gap", and "Market Trend".
  `;

  try {
    const response = await ai.models.generateContent({
      model: "gemini-3.1-pro-preview",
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
            analysis: { type: Type.STRING },
            targetSession: { type: Type.STRING }
          },
          required: ["predictions", "analysis", "targetSession"]
        }
      }
    });

    return JSON.parse(response.text) as AIPredictionResponse;
  } catch (error) {
    console.error("AI Prediction Error:", error);
    return null;
  }
}
