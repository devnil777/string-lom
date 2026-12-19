class AIAgentProvider {
    constructor(llmClient) {
        this.llmClient = llmClient;
    }

    async executeLocalLogic(structure, testData) {
        // Here we simulate the pipeline execution with test data
        // For security and simplicity, we just use the existing tools

        let currentData = [...testData];
        let executionLog = [];

        try {
            const blocks = Array.isArray(structure) ? structure : structure.blocks;

            for (const block of blocks) {
                if (block.type === 'source') {
                    // source block uses its own text, we override with test_data if it's the first block
                    // But actually it's better to just pass testData to the first processing block
                    continue;
                }

                const toolsList = typeof window !== 'undefined' && window.TOOLS ? window.TOOLS : (typeof TOOLS !== 'undefined' ? TOOLS : []);
                const toolDef = toolsList.find(t => t.id === block.type);
                if (toolDef) {
                    const params = block.params || block.data || {};
                    const result = await toolDef.process(currentData, params, null, null);
                    if (result && result.result) {
                        currentData = result.result;
                        executionLog.push({ type: block.type, status: 'ok', output: currentData.slice(0, 5) });
                    } else if (result && result.stats && result.stats.msg) {
                        executionLog.push({ type: block.type, status: 'warning', msg: result.stats.msg });
                    }
                } else {
                    executionLog.push({ type: block.type, status: 'error', msg: 'Tool not found' });
                }
            }
            console.log("--- Chain Execution Result ---", { status: 'ok', final_output: currentData, log: executionLog });
            return { status: 'ok', final_output: currentData, log: executionLog };
        } catch (e) {
            console.error("--- Chain Execution Error ---", e);
            return { status: 'error', error: e.message };
        }
    }
}

class OptimizedAIAgent {
    constructor() {
        this.max_cycles = 3;
        this.chat_history = [];
        this.provider = new AIAgentProvider(window.llmClient);

        this.generation_schema = {
            "type": "object",
            "properties": {
                "test_cases": { "type": "array", "items": { "type": "string" } },
                "logic_structure": {
                    "type": "array",
                    "items": {
                        "type": "object",
                        "properties": {
                            "type": { "type": "string" },
                            "params": { "type": "object" }
                        }
                    }
                }
            },
            "required": ["test_cases", "logic_structure"]
        };

        this.verification_schema = {
            "type": "object",
            "properties": {
                "status": { "type": "string", "enum": ["ok", "validation_error", "test_data_error"] },
                "message": { "type": "string" },
                "summary": { "type": "string" },
                "recommendation": { "type": "string" }
            },
            "required": ["status", "message", "summary", "recommendation"]
        };
    }

    on_step_update(i18n_key, message, data = {}) {
        if (this.on_step) {
            this.on_step({ i18n_key, message, data });
        }
    }

    async run(user_task, current_chain, allow_new_blocks = false, on_step = null) {
        this.on_step = on_step;
        this.chat_history = [];

        this.on_step_update('start', 'Starting AI agent...');

        this.chat_history.push({
            "role": "system",
            "content": this.get_system_instruction()
        });

        this.chat_history.push({
            "role": "user",
            "content": this.create_start_prompt(user_task, current_chain)
        });

        let last_error_description = null;
        let final_result = null;

        for (let cycle = 0; cycle < this.max_cycles; cycle++) {
            this.on_step_update('cycle_start', `Starting generation cycle ${cycle + 1}...`, { current: cycle + 1, max: this.max_cycles });

            // STEP 1: Generation
            if (cycle > 0) {
                const fix_prompt = this.create_fix_prompt(last_error_description);
                this.chat_history.push({ "role": "user", "content": fix_prompt });
            }

            this.on_step_update('generation_start', 'Generating processing logic...');

            let generation_result;
            try {
                generation_result = await this.provider.llmClient.callLLMWithSchema(
                    this.chat_history,
                    this.generation_schema
                );

                this.chat_history.push({
                    "role": "assistant",
                    "content": JSON.stringify(generation_result)
                });
            } catch (e) {
                this.on_step_update('generation_error', 'Error generating structure.');
                last_error_description = `LLM generation failed: ${e.message}`;
                if (cycle === this.max_cycles - 1) {
                    final_result = { status: "failed", reason: "Error generating structure", last_error: last_error_description };
                }
                continue;
            }

            // STEP 2: Execution
            this.on_step_update('execution_start', 'Executing generated logic with test cases...');
            const test_cases = generation_result.test_cases || [];
            const logic_structure = generation_result.logic_structure || generation_result.blocks || [];

            const execution_output = await this.provider.executeLocalLogic(
                logic_structure,
                test_cases
            );

            // STEP 3: Verification
            this.on_step_update('verification_start', 'Verifying execution results...');
            const verification_prompt = this.create_verification_prompt(
                user_task,
                test_cases,
                execution_output
            );

            let verification_result;
            try {
                verification_result = await this.provider.llmClient.callLLMWithSchema(
                    [
                        { "role": "system", "content": "You are a verification agent. You MUST output ONLY valid JSON." },
                        { "role": "user", "content": verification_prompt }
                    ],
                    this.verification_schema
                );
            } catch (e) {
                this.on_step_update('verification_error', 'Error during verification.');
                last_error_description = `Verification failed: ${e.message}`;
                if (cycle === this.max_cycles - 1) {
                    final_result = { status: "failed", reason: "Error in verification", last_error: last_error_description };
                }
                continue;
            }

            // ANALYSIS
            if (verification_result.status === "ok") {
                this.on_step_update('verification_success', 'Chain verification successful!');
                final_result = {
                    status: "success",
                    structure: logic_structure,
                    execution_output: execution_output,
                    verification_summary: verification_result.summary
                };
                break;
            } else {
                this.on_step_update('verification_failed', verification_result.message || "Unknown error during verification");
                last_error_description = verification_result.message || "Unknown error during verification";
                last_error_description += "\nRecommendation: " + verification_result.recommendation || "";
                console.log(`Verification error: ${last_error_description}`);

                if (cycle === this.max_cycles - 1) {
                    final_result = {
                        status: "failed",
                        reason: "Max cycles reached without success",
                        last_error: last_error_description
                    };
                }
            }
        }

        this.on_step_update('end', 'Processing complete.');

        return this.generate_user_summary(final_result);
    }

    get_system_instruction() {
        const toolsList = typeof window !== 'undefined' && window.TOOLS ? window.TOOLS : (typeof TOOLS !== 'undefined' ? TOOLS : []);
        const lang = (typeof LANG_EN !== 'undefined') ? LANG_EN : {};

        const toolsDesc = toolsList.map(t => {
            const params = t.params ? t.params.map(p => {
                const label = lang[p.label] || p.label || '';
                let typeStr = p.type;
                if (p.type === 'select' && p.options) {
                    const opts = p.options.map(o => `${o.v}: ${lang[o.l] || o.l}`).join(', ');
                    typeStr += ` [${opts}]`;
                }
                return `${p.id} (${typeStr}): ${label}`;
            }).join(', ') : 'None';
            const desc = lang[t.description] || t.description || lang[t.title] || t.title || '';
            return `- ${t.id}: ${desc}\n  Params: ${params}`;
        }).join('\n');

        return `You are an AI assistant for StringLOM, a visual data processing pipeline tool.
Your task is to create or modify a chain of processing blocks based on the user's request.
A chain is a JSON array of block objects.
Available blocks and their parameters:
${toolsDesc}

IMPORTANT RULES:
1. ALWAYS respond with valid JSON ONLY. No markdown wrappers, no explanations outside the JSON.
2. The output MUST follow this schema:
{
  "test_cases": ["string", "string"], // An array of test strings to verify the logic
  "logic_structure": [                // The chain of blocks
    {
      "id": "unique-id",
      "type": "block_type",
      "data": { "param_name": "param_value" }
    }
  ]
}
3. The chain must typically start with a "source" block to receive input data, unless it's a completely empty chain. Keep {"type": "source", "params": {}} as the first element.`;
    }

    create_start_prompt(user_task, current_chain) {
        let prompt = `User Task: ${user_task}\n\n`;
        if (current_chain && current_chain.length > 0) {
            prompt += `Current Chain:\n${JSON.stringify(current_chain, null, 2)}\n\nPlease modify the current chain to achieve the User Task. Return the full modified chain in the JSON output.`;
        } else {
            prompt += `Please generate a new chain of blocks to achieve the User Task.`;
        }

        prompt += `\n\nRemember, your output MUST be a JSON object containing "test_cases" and "logic_structure" properties. For example:
{
  "test_cases": ["test line 1", "test line 2"],
  "logic_structure": [
    { "type": "source", "params": {} },
    { "type": "regex", "params": { "pattern": "\\\\d+", "replacement": "", "caseInsensitive": false } },
    { "type": "sort", "params": { "order": "asc" } }
  ]
}`;
        return prompt;
    }

    create_verification_prompt(user_task, test_cases, execution_output) {
        const outputForPrompt = execution_output.status === 'ok'
            ? execution_output.final_output
            : execution_output;

        return `### TASK TO VERIFY
User Task: ${user_task}

### TEST INPUT
${JSON.stringify(test_cases, null, 2)}

### ACTUAL EXECUTION OUTPUT
${JSON.stringify(outputForPrompt, null, 2)}

### VERIFICATION PROTOCOL
1. DATA INTEGRITY CHECK FIRST: Evaluate whether the User Task is unambiguous and the Test Input is sufficient, correctly structured, and logically aligned with the goal.
2. If the User Task or Test Input contains contradictions, missing context, invalid formats, or makes verification impossible → set "status": "test_data_error".
3. If data is valid but the *final_output* array deviates from the task requirements (wrong content, incorrect order, missing/extra items, or unprocessed results) → set "status": "validation_error".
4. If data is valid and *final_output* matches the task exactly in content and order → set "status": "ok".
5. "message": Precisely describe the discrepancy or data flaw. Use empty string "" if "ok".
6. "summary": Provide a strict 1-sentence conclusion.
7. "recommendation": Give a concrete, actionable step to resolve the issue (e.g., fix test data format, clarify task constraints, or adjust execution logic). Use empty string "" if "ok".
8. All text fields ("message", "summary", "recommendation") MUST be written in english.

IMPORTANT: Never guess expected outputs when test data is flawed. Always flag data issues first. Return ONLY valid JSON.`;

        /*
                return `You need to verify if the generated chain successfully solves the user's task.
        
        User Task: ${user_task}
        
        Test Cases used:
        ${JSON.stringify(test_cases, null, 2)}
        
        Execution Output:
        ${JSON.stringify(execution_output, null, 2)}
        
        Evaluate if the output matches the expected result for the user's task.
        Respond with a JSON object:
        {
          "status": "ok" | "error",
          "message": "Detailed description of the error if status is error, otherwise empty.",
          "summary": "Short summary of what was achieved or what failed."
        }
        IMPORTANT: Your 'message' and 'summary' fields MUST be in the same language as the original User Task.
        ONLY return the JSON object.`;
        */
    }
    create_fix_prompt(error_description) {
        return `The previous generation failed verification due to the following error:
${error_description}

Task: Precisely correct the logic_structure to resolve this exact error while preserving all previously valid components.

Requirements:
1. Root Cause Analysis: Identify the specific flaw in the previous output that triggered the error.
2. Targeted Fix: Modify ONLY the problematic sections. Do NOT rewrite, refactor, or alter correctly functioning parts.
3. Consistency: Ensure "test_cases" remain fully aligned with the updated "logic_structure".
4. Pre-Output Validation: Internally verify that the corrected output would pass the original verification check before returning.
5. Strict JSON Output: Return ONLY a valid JSON object containing exactly two keys: "logic_structure" and "test_cases". Do NOT include markdown, code blocks, explanations, or any extra text. Ensure strict JSON syntax compliance (double quotes, no trailing commas, proper escaping).

Return the corrected JSON now.`;
    }

    generate_user_summary(final_result) {
        if (!final_result) {
            return {
                status: "failed",
                message: "Не удалось получить результат генерации (неизвестная ошибка)."
            };
        }

        if (final_result.status === "success") {
            let message = "";
            if (final_result.execution_output && final_result.execution_output.final_output) {
                message = final_result.execution_output.final_output.join('\n');
            }
            if (final_result.verification_summary) {
                message += (message ? "\n\n" : "") + final_result.verification_summary;
            }
            return {
                status: "success",
                message: message.trim(),
                chain: final_result.structure
            };
        } else {
            let errorMsg = `Ошибка: ${final_result.reason || "неизвестно"}`;
            if (final_result.last_error) {
                errorMsg += `\nПодробности: ${final_result.last_error}`;
            }
            return {
                status: "failed",
                message: errorMsg.trim()
            };
        }
    }
}

