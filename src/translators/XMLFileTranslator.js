import fs from 'fs';
import { TranslateUtils } from '../utils/TranslateUtils.js';
import { AbstractTemplateTranslator } from './AbstractTemplateTranslator.js';

/**
 * XML文件翻译器 - 对应Java的XMLFileTranslate
 * 支持 .cpt, .frm 等XML格式的模板文件
 */
export class XMLFileTranslator extends AbstractTemplateTranslator {
    constructor(filePath) {
        super(filePath);
    }

    /**
     * 提取XML文件中的中文文本
     * @returns {Promise<string[]>} 中文文本数组
     */
    async matchChinese() {
        try {
            const content = await fs.promises.readFile(this.filePath, 'utf8');
            return TranslateUtils.matchChineseInContent(content);
        } catch (error) {
            console.error('XML文件读取错误:', error);
            throw error;
        }
    }

    /**
     * 翻译XML文件
     * @param {string} targetPath 目标文件路径
     * @param {Array} translateData 翻译数据 [{key: string, value: string}]
     * @param {Object} options 翻译选项
     */
    async translateTemplate(targetPath, translateData, options = {}) {
        try {
            // 确保目标目录存在
            this.ensureTargetDirectory(targetPath);

            // 读取源文件内容
            const content = await fs.promises.readFile(this.filePath, 'utf8');

            // 执行翻译
            const translatedContent = TranslateUtils.translateContent(content, translateData);

            // 写入目标文件
            await fs.promises.writeFile(targetPath, translatedContent, 'utf8');

            console.log(`XML文件翻译完成: ${targetPath}`);

        } catch (error) {
            console.error('XML文件翻译错误:', error);
            throw error;
        }
    }
}