import os
from typing import TypedDict
from langgraph.graph import StateGraph, END
from langchain_groq import ChatGroq
from langchain_core.messages import HumanMessage
from dotenv import load_dotenv

load_dotenv()

# Ensure we have the API key
llm = ChatGroq(model="llama-3.3-70b-versatile", temperature=0.0)

# 1. Define the State
class GradingState(TypedDict):
    student_answer: str
    rubric: str
    draft_score: int
    draft_justification: str
    review_status: str # "approved" or "rejected"
    revision_count: int
    final_score: int
    final_justification: str

# 2. Define the Nodes (The Agents)

def evaluator_node(state: GradingState):
    print("[NODE: Evaluator] Drafting initial grade with LLM...")
    prompt = f"""
    You are an expert grader. Grade the following answer based on the rubric.
    Return ONLY a valid JSON object with exactly two keys: "score" (integer) and "justification" (string).
    
    Answer: {state['student_answer']}
    Rubric: {state['rubric']}
    """
    
    response = llm.invoke([HumanMessage(content=prompt)]).content
    
    import json
    try:
        clean_resp = response.replace("```json", "").replace("```", "").strip()
        parsed = json.loads(clean_resp)
        score = parsed.get("score", 0)
        justification = parsed.get("justification", "Failed to parse.")
    except Exception as e:
        score = 0
        justification = f"Error parsing LLM response: {response}"
        
    return {"draft_score": score, "draft_justification": justification, "revision_count": 0}

def critic_node(state: GradingState):
    print(f"[NODE: Critic] Reviewing the draft grade (Revision {state.get('revision_count', 0)})...")
    
    # Prevent infinite loops
    if state.get("revision_count", 0) >= 2:
        print("  -> Critic force-approved (Max revisions reached).")
        return {"review_status": "approved"}
        
    prompt = f"""
    You are a strict reviewer. Review this draft grade.
    Answer: {state['student_answer']}
    Rubric: {state['rubric']}
    Proposed Score: {state['draft_score']}
    Justification: {state['draft_justification']}
    
    If the justification is less than 30 words, or if the score doesn't match the rubric, reject it.
    Return ONLY a JSON object with one key: "status" (must be "approved" or "rejected").
    """
    
    response = llm.invoke([HumanMessage(content=prompt)]).content
    
    import json
    try:
        clean_resp = response.replace("```json", "").replace("```", "").strip()
        parsed = json.loads(clean_resp)
        status = parsed.get("status", "approved").lower()
    except:
        status = "approved"
        
    print(f"  -> Critic {status} the grade.")
    return {"review_status": status}

def reviser_node(state: GradingState):
    print("[NODE: Reviser] Revising the grade based on Critic's rejection...")
    prompt = f"""
    The critic rejected the following grade. Please expand the justification significantly (at least 40 words) and ensure accuracy.
    Answer: {state['student_answer']}
    Rubric: {state['rubric']}
    Proposed Score: {state['draft_score']}
    Justification: {state['draft_justification']}
    
    Return ONLY a JSON object with exactly two keys: "score" (integer) and "justification" (string).
    """
    
    response = llm.invoke([HumanMessage(content=prompt)]).content
    
    import json
    try:
        clean_resp = response.replace("```json", "").replace("```", "").strip()
        parsed = json.loads(clean_resp)
        score = parsed.get("score", state['draft_score'])
        justification = parsed.get("justification", state['draft_justification'])
    except:
        score = state['draft_score']
        justification = state['draft_justification'] + " (Revised)"
        
    new_count = state.get("revision_count", 0) + 1
    return {"draft_score": score, "draft_justification": justification, "review_status": "revised", "revision_count": new_count}

def finalize_node(state: GradingState):
    print("[NODE: Finalize] Preparing final payload for the TA dashboard...")
    return {
        "final_score": state["draft_score"],
        "final_justification": state["draft_justification"]
    }

# 3. Define the Edges (The Flowchart Logic)
def should_revise(state: GradingState):
    if state["review_status"] == "rejected":
        return "revise"
    return "finalize"

# 4. Build the Graph
workflow = StateGraph(GradingState)
workflow.add_node("evaluate", evaluator_node)
workflow.add_node("critic", critic_node)
workflow.add_node("revise", reviser_node)
workflow.add_node("finalize", finalize_node)

workflow.set_entry_point("evaluate")
workflow.add_edge("evaluate", "critic")
workflow.add_conditional_edges("critic", should_revise, {"revise": "revise", "finalize": "finalize"})
workflow.add_edge("revise", "critic")
workflow.add_edge("finalize", END)

app = workflow.compile()

if __name__ == "__main__":
    print("\n--- Starting LLM-powered LangGraph Grading Agent ---\n")
    
    initial_state = {
        "student_answer": "C_6H_12O_6 + 6O_2 -> 6CO_2 + 6H_2O + ATP",
        "rubric": "100 points for full equation. 80 points if ATP is present but incomplete. 0 points otherwise.",
        "revision_count": 0
    }
    
    for output in app.stream(initial_state):
        for key, value in output.items():
            print(f"Output from node '{key}':")
            print("---")
            
    print("\n--- Final Output ---")
    print(app.invoke(initial_state))
