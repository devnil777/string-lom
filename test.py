import litellm
from typing import Dict, Any, Optional

def ask_llm(
    prompt: str,
    model: str,
    config: Optional[Dict[str, Any]] = None
) -> str:
    messages = [{"role": "user", "content": prompt}]
    
    # Базовые параметры
    params: Dict[str, Any] = {
        "model": model,
        "messages": messages,
        "temperature": 0.3,
        "max_tokens": 1024,
    }
    
    # Переопределяем/дополняем из config
    if config:
        params.update(config)
        
    response = litellm.completion(**params)
    return response.choices[0].message.content

# ─── Примеры использования ───────────────────────────────────────────
# 1. Дефолтные настройки
# print(ask_llm("Кратко: что такое RAG?", "ollama/gpt-oss:20b"))

# 2. Gemini через HTTPS прокси
# litellm передает параметры в requests, поэтому можно использовать proxies

# 3. Ollama с указанием адреса (api_base)
print(ask_llm(
    "Кратко: что такое RAG?", 
     "ollama/gemma4",
     config={
         "api_base": "http://core.local:11434"
     }
 ))


#print(ask_llm(
#     "Привет! Кто ты?", 
#     "gemini/gemini-2.5-flash",
#     config={
#         "api_key": "AIzaSyDxs7So9MeJXzLxUSwycsnApbdM_d1vd_Q"
#     }
# ))

#,
#         "proxies": {
#             "http": "http://127.0.0.1:7890",
#             "https": "http://127.0.0.1:7890"
#         }