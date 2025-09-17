import OpenAI from 'openai';
import chalk from 'chalk';

/**
 * AI翻译服务
 * 支持多种AI翻译API
 */
export class AITranslateService {
    constructor(config) {
        this.config = config;
        this.client = null;
        this.initializeClient();
    }

    /**
     * 初始化AI客户端
     */
    initializeClient() {
        switch (this.config.provider) {
            case 'openai':
                this.client = new OpenAI({
                    apiKey: this.config.apiKey,
                    baseURL: this.config.baseURL
                });
                break;
            case 'claude':
                // 可以扩展支持Claude API
                throw new Error('Claude API暂未实现');
            case 'deepseek':
                this.client = new OpenAI({
                    apiKey: this.config.apiKey,
                    baseURL: this.config.baseURL
                });
                break;
            default:
                throw new Error(`不支持的AI提供商: ${this.config.provider}`);
        }
    }

    /**
     * 批量翻译中文文本
     * @param {string[]} chineseTexts 中文文本数组
     * @param {string} targetLanguage 目标语言
     * @returns {Promise<Array>} 翻译结果 [{key: string, value: string}]
     */
    async batchTranslate(chineseTexts, targetLanguage = 'English') {
        if (!chineseTexts || chineseTexts.length === 0) {
            return [];
        }

        console.log(chalk.blue(`开始AI翻译，共${chineseTexts.length}个文本...`));

        const results = [];
        const batchSize = this.config.batchSize || 20; // 每批处理的文本数量

        // 分批处理，避免API限制
        for (let i = 0; i < chineseTexts.length; i += batchSize) {
            const batch = chineseTexts.slice(i, i + batchSize);
            console.log(chalk.gray(`处理第${Math.floor(i / batchSize) + 1}批 (${batch.length}个文本)...`));

            try {
                const batchResults = await this.translateBatch(batch, targetLanguage);
                results.push(...batchResults);

                // 添加延迟，避免API频率限制
                if (i + batchSize < chineseTexts.length) {
                    await this.delay(this.config.delayMs || 1000);
                }
            } catch (error) {
                console.error(chalk.red(`第${Math.floor(i / batchSize) + 1}批翻译失败:`), error.message);

                // 单个文本逐一翻译作为降级策略
                for (const text of batch) {
                    try {
                        const result = await this.translateSingle(text, targetLanguage);
                        results.push(result);
                        await this.delay(500); // 更短的延迟
                    } catch (singleError) {
                        console.warn(chalk.yellow(`跳过翻译失败的文本: ${text}`));
                        results.push({ key: text, value: text }); // 保持原文
                    }
                }
            }
        }

        console.log(chalk.green(`翻译完成！成功翻译${results.length}个文本`));
        return results;
    }

    /**
     * 翻译一批文本
     * @param {string[]} texts 文本数组
     * @param {string} targetLanguage 目标语言
     * @returns {Promise<Array>} 翻译结果
     */
    async translateBatch(texts, targetLanguage) {
        const prompt = this.buildBatchTranslatePrompt(texts, targetLanguage);

        const response = await this.client.chat.completions.create({
            model: this.config.model || 'gpt-3.5-turbo',
            messages: [
                {
                    role: 'system',
                    content: this.getSystemPrompt(targetLanguage)
                },
                {
                    role: 'user',
                    content: prompt
                }
            ],
            temperature: 0.1,
            max_tokens: 4000
        });

        const content = response.choices[0]?.message?.content;
        if (!content) {
            throw new Error('AI返回空响应');
        }

        return this.parseBatchResponse(content, texts);
    }

    /**
     * 翻译单个文本
     * @param {string} text 文本
     * @param {string} targetLanguage 目标语言
     * @returns {Promise<Object>} 翻译结果
     */
    async translateSingle(text, targetLanguage) {
        const response = await this.client.chat.completions.create({
            model: this.config.model || 'gpt-3.5-turbo',
            messages: [
                {
                    role: 'system',
                    content: this.getSystemPrompt(targetLanguage)
                },
                {
                    role: 'user',
                    content: `请翻译：${text}`
                }
            ],
            temperature: 0.1,
            max_tokens: 500
        });

        const translatedText = response.choices[0]?.message?.content?.trim();
        return {
            key: text,
            value: translatedText || text
        };
    }

    /**
     * 获取系统提示词
     * @param {string} targetLanguage 目标语言
     * @returns {string} 系统提示词
     */
    getSystemPrompt(targetLanguage) {
        return `你是一个专业的翻译专家，专门翻译报表模板中的文本。
翻译要求：
1. 将中文翻译为"${targetLanguage}"
2. 保持专业术语的准确性
3. 适合报表、图表、表单等业务场景
4. 简洁明了，符合UI界面显示习惯
5. 对于专有名词或品牌名称，保持原样或音译
6. 保持格式（如果有HTML标签或特殊符号）

只返回翻译结果，不要添加解释`;
    }

    /**
     * 构建批量翻译提示词
     * @param {string[]} texts 文本数组
     * @param {string} targetLanguage 目标语言
     * @returns {string} 提示词
     */
    buildBatchTranslatePrompt(texts, targetLanguage) {
        const numberedTexts = texts.map((text, index) => `${index + 1}. ${text}`).join('\n');

        return `请将以下中文文本翻译为"${targetLanguage}"。
请严格按照"序号. 翻译结果"的格式返回，保持序号对应关系：

"${numberedTexts}"

翻译结果：`;
    }

    /**
     * 解析批量翻译响应
     * @param {string} content AI响应内容
     * @param {string[]} originalTexts 原始文本
     * @returns {Array} 翻译结果
     */
    parseBatchResponse(content, originalTexts) {
        const lines = content.split('\n').filter(line => line.trim());
        const results = [];

        for (let i = 0; i < originalTexts.length; i++) {
            const originalText = originalTexts[i];
            let translatedText = originalText; // 默认保持原文

            // 查找对应序号的翻译结果
            const pattern = new RegExp(`^${i + 1}\\.\\s*(.+)`, 'i');
            const matchedLine = lines.find(line => pattern.test(line.trim()));

            if (matchedLine) {
                const match = matchedLine.trim().match(pattern);
                if (match && match[1]) {
                    translatedText = match[1].trim();
                }
            }

            results.push({
                key: originalText,
                value: translatedText
            });
        }

        return results;
    }

    /**
     * 延迟函数
     * @param {number} ms 毫秒
     * @returns {Promise} Promise对象
     */
    delay(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }

    /**
     * 验证翻译结果质量
     * @param {Array} translateResults 翻译结果
     * @returns {Object} 质量报告
     */
    validateTranslateQuality(translateResults) {
        const report = {
            total: translateResults.length,
            successful: 0,
            failed: 0,
            unchanged: 0,
            issues: []
        };

        translateResults.forEach((result, index) => {
            const { key, value } = result;

            if (!value || value.trim() === '') {
                report.failed++;
                report.issues.push(`第${index + 1}项：翻译结果为空`);
            } else if (key === value) {
                report.unchanged++;
            } else {
                report.successful++;
            }

            // 检查可能的翻译问题
            if (value && value.length > key.length * 3) {
                report.issues.push(`第${index + 1}项：翻译结果异常长（原文: ${key}）`);
            }
        });

        return report;
    }

    /**
     * 保存翻译缓存
     * @param {Array} translateResults 翻译结果
     * @param {string} cacheFile 缓存文件路径
     */
    async saveTranslateCache(translateResults, cacheFile) {
        const fs = await import('fs');
        const cache = {};

        translateResults.forEach(result => {
            cache[result.key] = result.value;
        });

        await fs.promises.writeFile(cacheFile, JSON.stringify(cache, null, 2), 'utf8');
        console.log(chalk.green(`翻译缓存已保存到: ${cacheFile}`));
    }

    /**
     * 加载翻译缓存
     * @param {string} cacheFile 缓存文件路径
     * @returns {Promise<Object>} 缓存数据
     */
    async loadTranslateCache(cacheFile) {
        const fs = await import('fs');

        try {
            if (fs.existsSync(cacheFile)) {
                const content = await fs.promises.readFile(cacheFile, 'utf8');
                return JSON.parse(content);
            }
        } catch (error) {
            console.warn(chalk.yellow(`加载翻译缓存失败: ${error.message}`));
        }

        return {};
    }
}