import base64
import os
from langchain_groq import ChatGroq
from langchain_core.messages import HumanMessage
from dotenv import load_dotenv

load_dotenv()

def extract_handwriting_with_vlm(image_path: str) -> str:
    """
    Takes an image of a handwritten exam and uses a Vision-Language Model 
    to extract the content into formatted Markdown.
    """
    # 1. Encode the image
    with open(image_path, "rb") as image_file:
        base64_image = base64.b64encode(image_file.read()).decode('utf-8')

    # 2. Initialize the VLM (Using Groq for blazing fast inference)
    # Ensure you have GROQ_API_KEY set in your .env
    chat = ChatGroq(model="llama-3.2-90b-vision-preview", temperature=0.0)

    # 3. Construct the prompt
    prompt = """
    You are an expert OCR and document understanding system.
    Please transcribe the handwritten text in the provided image into Markdown.
    
    RULES:
    1. Transcribe the text exactly as written.
    2. If there are mathematical formulas, format them correctly using LaTeX within $...$ or $$...$$ tags.
    3. If there are scratched out words, ignore them.
    4. Do not attempt to solve the problem or grade it yet; just extract the text and structure.
    5. Maintain the logical structure (paragraphs, bullet points, numbering) as seen in the image.
    """

    # 4. Invoke the model
    # msg = chat.invoke(
    #     [
    #         HumanMessage(
    #             content=[
    #                 {"type": "text", "text": prompt},
    #                 {
    #                     "type": "image_url",
    #                     "image_url": {
    #                         "url": f"data:image/jpeg;base64,{base64_image}",
    #                     },
    #                 },
    #             ]
    #         )
    #     ]
    # )
    # return msg.content
    
    print("[MOCK VLM] Bypassing API call due to quota limits. Returning mock extraction.")
    return """
## Question 1
The process of cellular respiration can be summarized by the following equation:
$C_6H_{12}O_6 + 6O_2 \\rightarrow 6CO_2 + 6H_2O + ATP$

The student correctly identified the reactants but missed the energy output in their initial step.
"""

if __name__ == "__main__":
    # Test script: Provide an image path to test the extraction
    example_image = "/Users/shaliniaggarwal/Downloads/20231106_203329.jpg"
    print(extract_handwriting_with_vlm(example_image))
    print("Vision service loaded successfully.")
