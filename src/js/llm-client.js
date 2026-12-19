class LLMClient {
    constructor() {
        this.settings = this.loadSettings();
    }

    loadSettings() {
        const defaults = {
            baseUrl: '',
            provider: 'litellm',
            model: '',
            apiKey: '',
            apiBase: ''
        };
        const saved = localStorage.getItem('stringlom_llm_settings');
        if (!saved) {
            return defaults;
        }

        try {
            const parsed = JSON.parse(saved);
            const settings = { ...defaults, ...parsed, provider: 'litellm' };
            if (settings.model === 'qwen3-coder-plus') {
                settings.model = '';
            }
            localStorage.removeItem('qwen_oauth');
            if (parsed.provider !== 'litellm' || parsed.model !== settings.model) {
                localStorage.setItem('stringlom_llm_settings', JSON.stringify(settings));
            }
            return settings;
        } catch (e) {
            return defaults;
        }
    }

    saveSettings(settings) {
        this.settings = { ...this.settings, ...settings };
        localStorage.setItem('stringlom_llm_settings', JSON.stringify(this.settings));
    }

    isConfigured() {
        return !!(this.settings && this.settings.baseUrl && this.settings.baseUrl.trim());
    }

    async process(lines, params, blockId, ui) {
        if (!this.settings.baseUrl) {
            throw new Error('LLM Proxy Base URL is not configured in settings.');
        }

        const batchSize = parseInt(params.batchSize) || 1;
        const results = [];
        let totalPromptTokens = 0;
        let totalCompletionTokens = 0;

        for (let i = 0; i < lines.length; i += batchSize) {
            const batch = lines.slice(i, i + batchSize);
            const userContent = batch.map(line => params.promptTemplate.replace('{{ line }}', line)).join('\n');

            const fetchUrl = `${this.settings.baseUrl}/litellm/completion`;
            const fetchHeaders = {
                'Content-Type': 'application/json'
            };
            const payload = {
                model: this.settings.model,
                messages: [
                    { role: 'system', content: params.systemPrompt },
                    { role: 'user', content: userContent }
                ],
                stream: false,
                api_key: this.settings.apiKey,
                api_base: this.settings.apiBase
            };

            const response = await fetch(fetchUrl, {
                method: 'POST',
                headers: fetchHeaders,
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                const err = await response.json().catch(() => ({}));
                throw new Error(err.error?.message || err.error || `HTTP ${response.status}`);
            }

            const data = await response.json();
            const reply = data.choices?.[0]?.message?.content || '';
            results.push(...reply.split('\n'));

            if (data.usage) {
                totalPromptTokens += data.usage.prompt_tokens || 0;
                totalCompletionTokens += data.usage.completion_tokens || 0;
            }
        }

        return {
            result: results,
            stats: {
                [i18n.t('tool_llm_stats_prompt')]: totalPromptTokens,
                [i18n.t('tool_llm_stats_completion')]: totalCompletionTokens,
                [i18n.t('tool_llm_stats_tokens')]: totalPromptTokens + totalCompletionTokens
            }
        };
    }

    async callLLMWithSchema(messages, schema) {
        // Native JSON Mode
        if (!this.settings.baseUrl) {
            throw new Error('LLM Proxy Base URL is not configured in settings.');
        }

        const fetchUrl = `${this.settings.baseUrl}/litellm/completion`;
        const fetchHeaders = {
            'Content-Type': 'application/json'
        };

        const msgs = [...messages];
        // Append schema requirement to the last message to strongly enforce it
        if (msgs.length > 0 && schema) {
            msgs[msgs.length - 1].content += '\n\nIMPORTANT: You must output ONLY a valid JSON object strictly matching this JSON schema:\n' + JSON.stringify(schema, null, 2);
        }

        const payload = {
            model: this.settings.model,
            messages: msgs,
            response_format: { type: "json_object" },
            stream: false,
            api_key: this.settings.apiKey,
            api_base: this.settings.apiBase
        };

        let dbg = "--- LLM Request ---\n";
        msgs.forEach(msg => {
            dbg += `[${msg.role.toUpperCase()}]\n`;
            dbg += msg.content + "\n";
        });
        dbg += "-------------------\n";

        const response = await fetch(fetchUrl, {
            method: 'POST',
            headers: fetchHeaders,
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            const err = await response.json().catch(() => ({}));
            throw new Error(err.error?.message || `HTTP ${response.status}`);
        }

        const data = await response.json();
        const content = data.choices?.[0]?.message?.content || '{}';

        dbg += "--- LLM Response ---\n";
        dbg += content + "\n";
        dbg += "--------------------\n";
        console.log(dbg);

        // Extract JSON block if it's wrapped in markdown
        let jsonStr = content.trim();
        if (jsonStr.startsWith('```json')) {
            jsonStr = jsonStr.substring(7);
            if (jsonStr.endsWith('```')) {
                jsonStr = jsonStr.substring(0, jsonStr.length - 3);
            }
        } else if (jsonStr.startsWith('```')) {
            jsonStr = jsonStr.substring(3);
            if (jsonStr.endsWith('```')) {
                jsonStr = jsonStr.substring(0, jsonStr.length - 3);
            }
        }

        try {
            return JSON.parse(jsonStr.trim());
        } catch (e) {
            throw new Error('LLM returned invalid JSON: ' + content);
        }
    }
}

window.llmClient = new LLMClient();
