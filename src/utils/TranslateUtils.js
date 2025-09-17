/**
 * 翻译工具类 - 对应Java的TranslateUtils
 */
export class TranslateUtils {
    // 中文字符正则表达式
    static CHINESE_PATTERN = /[\u4e00-\u9fa5]+/g;
    static CHINESE_WITH_PUNCTUATION = /[\u4E00-\u9FA5|！|，|。|（|）|《|》|"|"|？|：|；|【|】]+/g;

    /**
     * 检查字符串是否包含中文
     * @param {string} text 待检查的文本
     * @returns {boolean} 是否包含中文
     */
    static isContainChinese(text) {
        if (!text || typeof text !== 'string') {
            return false;
        }
        return this.CHINESE_WITH_PUNCTUATION.test(text);
    }

    /**
     * 从文本中提取所有中文字符串
     * @param {string} text 输入文本
     * @returns {string[]} 中文字符串数组
     */
    static matchChineseInText(text) {
        if (!text || typeof text !== 'string') {
            return [];
        }

        const matches = text.match(this.CHINESE_PATTERN);
        if (!matches) {
            return [];
        }

        // 去重并按长度排序
        const uniqueMatches = [...new Set(matches)];
        return uniqueMatches.sort((a, b) => a.length - b.length);
    }

    /**
     * 从多行文本中提取中文
     * @param {string} content 多行文本内容
     * @returns {string[]} 中文字符串数组
     */
    static matchChineseInContent(content) {
        if (!content) {
            return [];
        }

        const result = new Set();
        const lines = content.split('\n');

        for (const line of lines) {
            const chineseTexts = this.matchChineseInText(line);
            chineseTexts.forEach(text => result.add(text));
        }

        return Array.from(result).sort((a, b) => a.length - b.length);
    }

    /**
     * 翻译文本内容
     * @param {string} content 原始内容
     * @param {Array} translateData 翻译数据 [{key: string, value: string}]
     * @returns {string} 翻译后的内容
     */
    static translateContent(content, translateData) {
        if (!content || !translateData || translateData.length === 0) {
            return content;
        }

        let result = content;

        // 创建翻译映射并按长度排序
        const translateMap = new Map();
        translateData.forEach(item => {
            if (item.key && item.value) {
                translateMap.set(item.key, item.value);
            }
        });

        // 按键长度从长到短排序，避免短字符串影响长字符串
        const sortedKeys = Array.from(translateMap.keys())
            .sort((a, b) => b.length - a.length);

        // 执行替换
        for (const key of sortedKeys) {
            const value = translateMap.get(key);
            if (value) {
                // 处理XML特殊字符
                const processedValue = this.escapeXMLSpecialChars(value, key);
                result = result.split(key).join(processedValue);
            }
        }

        return result;
    }

    /**
     * 处理XML特殊字符转义
     * @param {string} newText 新文本
     * @param {string} originalText 原文本
     * @returns {string} 处理后的文本
     */
    static escapeXMLSpecialChars(newText, originalText) {
        if (!newText) return newText;

        // 检查新文本是否包含特殊字符，而原文本不包含
        const specialChars = /[&<>']/;
        if (specialChars.test(newText) && !specialChars.test(originalText)) {
            return newText
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/'/g, '&apos;');
        }

        return newText;
    }

    /**
     * 从JSON对象中提取中文
     * @param {Object} jsonObj JSON对象
     * @returns {string[]} 中文字符串数组
     */
    static extractChineseFromJSON(jsonObj) {
        const result = new Set();

        const traverse = (obj) => {
            if (typeof obj === 'string') {
                if (this.isContainChinese(obj)) {
                    const chineseTexts = this.matchChineseInText(obj);
                    chineseTexts.forEach(text => result.add(text));
                }
            } else if (Array.isArray(obj)) {
                obj.forEach(item => traverse(item));
            } else if (obj && typeof obj === 'object') {
                // 检查对象的键名
                for (const key in obj) {
                    if (this.isContainChinese(key)) {
                        const chineseTexts = this.matchChineseInText(key);
                        chineseTexts.forEach(text => result.add(text));
                    }
                    traverse(obj[key]);
                }
            }
        };

        traverse(jsonObj);
        return Array.from(result).sort((a, b) => a.length - b.length);
    }

    /**
     * 生成翻译报告
     * @param {string[]} chineseTexts 提取的中文文本
     * @param {Array} translateData 翻译数据
     * @returns {Object} 翻译报告
     */
    static generateTranslateReport(chineseTexts, translateData) {
        const translateMap = new Map();
        translateData.forEach(item => {
            if (item.key && item.value) {
                translateMap.set(item.key, item.value);
            }
        });

        const report = {
            totalChinese: chineseTexts.length,
            translatedCount: 0,
            untranslatedCount: 0,
            translated: [],
            untranslated: []
        };

        chineseTexts.forEach(text => {
            if (translateMap.has(text)) {
                report.translatedCount++;
                report.translated.push({
                    original: text,
                    translated: translateMap.get(text)
                });
            } else {
                report.untranslatedCount++;
                report.untranslated.push(text);
            }
        });

        return report;
    }

    /**
     * 验证翻译数据格式
     * @param {Array} translateData 翻译数据
     * @returns {Object} 验证结果
     */
    static validateTranslateData(translateData) {
        const result = {
            valid: true,
            errors: [],
            warnings: []
        };

        if (!Array.isArray(translateData)) {
            result.valid = false;
            result.errors.push('翻译数据必须是数组格式');
            return result;
        }

        const keySet = new Set();

        translateData.forEach((item, index) => {
            if (!item || typeof item !== 'object') {
                result.errors.push(`第${index + 1}项：数据项必须是对象`);
                return;
            }

            if (!item.key || typeof item.key !== 'string') {
                result.errors.push(`第${index + 1}项：key字段必须是非空字符串`);
            }

            if (!item.value || typeof item.value !== 'string') {
                result.warnings.push(`第${index + 1}项：value字段为空或不是字符串`);
            }

            if (item.key && keySet.has(item.key)) {
                result.warnings.push(`第${index + 1}项：发现重复的key: ${item.key}`);
            } else if (item.key) {
                keySet.add(item.key);
            }
        });

        if (result.errors.length > 0) {
            result.valid = false;
        }

        return result;
    }
}