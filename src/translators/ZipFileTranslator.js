import AdmZip from 'adm-zip';
import path from 'path';
import { fileURLToPath } from 'url';
import { TranslateUtils } from '../utils/TranslateUtils.js';
import { AbstractTemplateTranslator } from './AbstractTemplateTranslator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * ZIP文件翻译器 - 对应Java的ZipFileTranslate
 * 支持 .cptx, .frmx, .vis 等ZIP格式的模板文件
 */
export class ZipFileTranslator extends AbstractTemplateTranslator {
    constructor(filePath) {
        super(filePath);
    }

    /**
     * 提取ZIP文件中的中文文本
     * @returns {Promise<string[]>} 中文文本数组
     */
    async matchChinese() {
        const result = new Set();

        try {
            const zip = new AdmZip(this.filePath);
            const zipEntries = zip.getEntries();

            for (const entry of zipEntries) {
                const entryName = entry.entryName;

                // 跳过目录
                if (entry.isDirectory) {
                    continue;
                }

                // 处理支持的文件类型
                if (this.isSupportedFileType(entryName)) {
                    // 提取文件内容中的中文
                    const content = entry.getData().toString('utf8');
                    const chineseInContent = TranslateUtils.matchChineseInText(content);
                    chineseInContent.forEach(text => result.add(text));

                    // 提取文件名中的中文
                    const chineseInName = TranslateUtils.matchChineseInText(entryName);
                    chineseInName.forEach(text => result.add(text));
                }

                // 处理GLB文件（3D模型）
                if (entryName.endsWith('.glb')) {
                    try {
                        const glbChinese = await this.extractChineseFromGLB(entry);
                        glbChinese.forEach(text => result.add(text));
                    } catch (error) {
                        console.warn(`GLB文件解析失败: ${entryName}`, error.message);
                    }
                }
            }
        } catch (error) {
            console.error('ZIP文件解析错误:', error);
            throw error;
        }

        // 转换为数组并按长度排序（短字符串在前）
        return Array.from(result).sort((a, b) => a.length - b.length);
    }

    /**
     * 翻译ZIP文件
     * @param {string} targetPath 目标文件路径
     * @param {Array} translateData 翻译数据 [{key: string, value: string}]
     * @param {Object} options 翻译选项
     */
    async translateTemplate(targetPath, translateData, options = {}) {
        const { translateGlb = true } = options;

        try {
            const sourceZip = new AdmZip(this.filePath);
            const targetZip = new AdmZip();
            const zipEntries = sourceZip.getEntries();

            // 创建翻译映射
            const translateMap = new Map();
            translateData.forEach(item => {
                if (item.key && item.value) {
                    translateMap.set(item.key, item.value);
                }
            });

            // 按长度排序的翻译键（长字符串优先）
            const sortedKeys = Array.from(translateMap.keys())
                .sort((a, b) => b.length - a.length);

            for (const entry of zipEntries) {
                const entryName = entry.entryName;

                if (entry.isDirectory) {
                    // 目录：翻译目录名
                    const translatedName = this.translateString(entryName, sortedKeys, translateMap);
                    targetZip.addFile(translatedName, Buffer.alloc(0));
                    continue;
                }

                let translatedName = this.translateString(entryName, sortedKeys, translateMap);
                let fileContent = entry.getData();

                // 处理支持翻译的文件类型
                if (this.isSupportedFileType(entryName)) {
                    const content = fileContent.toString('utf8');
                    const translatedContent = this.translateString(content, sortedKeys, translateMap);
                    fileContent = Buffer.from(translatedContent, 'utf8');
                }
                // 处理GLB文件
                else if (entryName.endsWith('.glb') && translateGlb) {
                    try {
                        fileContent = await this.translateGLBFile(fileContent, translateData);
                    } catch (error) {
                        console.warn(`GLB文件翻译失败: ${entryName}`, error.message);
                    }
                }

                targetZip.addFile(translatedName, fileContent);
            }

            // 写入目标文件
            targetZip.writeZip(targetPath);
            console.log(`翻译完成: ${targetPath}`);

        } catch (error) {
            console.error('ZIP文件翻译错误:', error);
            throw error;
        }
    }

    /**
     * 判断是否为支持的文件类型
     * @param {string} fileName 文件名
     * @returns {boolean} 是否支持
     */
    isSupportedFileType(fileName) {
        const supportedExtensions = ['.cpt', '.tpl', '.json', '.ec', '.chart'];
        return supportedExtensions.some(ext => fileName.endsWith(ext));
    }

    /**
     * 从GLB文件中提取中文（简化版本，不支持完整的GLTF解析）
     * @param {Object} zipEntry ZIP条目
     * @returns {Promise<string[]>} 中文文本数组
     */
    async extractChineseFromGLB(zipEntry) {
        try {
            const buffer = zipEntry.getData();

            // GLB文件格式：12字节头部 + JSON块 + 可选的BIN块
            if (buffer.length < 20) {
                return [];
            }

            // 检查GLB魔数
            const magic = buffer.readUInt32LE(0);
            if (magic !== 0x46546C67) { // "glTF"
                return [];
            }

            // 读取JSON块长度
            const jsonLength = buffer.readUInt32LE(12);
            const jsonStart = 20;

            if (jsonStart + jsonLength > buffer.length) {
                return [];
            }

            // 提取JSON内容
            const jsonBuffer = buffer.slice(jsonStart, jsonStart + jsonLength);
            const jsonContent = jsonBuffer.toString('utf8');

            // 从JSON中提取中文
            return TranslateUtils.matchChineseInText(jsonContent);

        } catch (error) {
            console.warn('GLB解析失败:', error.message);
            return [];
        }
    }

    /**
     * 翻译GLB文件内容
     * @param {Buffer} glbBuffer GLB文件内容
     * @param {Array} translateData 翻译数据
     * @returns {Promise<Buffer>} 翻译后的GLB内容
     */
    async translateGLBFile(glbBuffer, translateData) {
        try {
            if (glbBuffer.length < 20) {
                return glbBuffer;
            }

            // 创建翻译映射
            const translateMap = new Map();
            translateData.forEach(item => {
                if (item.key && item.value) {
                    translateMap.set(item.key, item.value);
                }
            });

            const sortedKeys = Array.from(translateMap.keys())
                .sort((a, b) => b.length - a.length);

            // 读取头部信息
            const magic = glbBuffer.readUInt32LE(0);
            const version = glbBuffer.readUInt32LE(4);
            const totalLength = glbBuffer.readUInt32LE(8);

            if (magic !== 0x46546C67) {
                return glbBuffer;
            }

            // 读取JSON块
            const jsonLength = glbBuffer.readUInt32LE(12);
            const jsonType = glbBuffer.readUInt32LE(16);
            const jsonStart = 20;

            if (jsonType !== 0x4E4F534A) { // "JSON"
                return glbBuffer;
            }

            // 提取并翻译JSON
            const jsonBuffer = glbBuffer.slice(jsonStart, jsonStart + jsonLength);
            let jsonContent = jsonBuffer.toString('utf8');

            // 执行翻译
            jsonContent = this.translateString(jsonContent, sortedKeys, translateMap);

            // 重建GLB文件
            const newJsonBuffer = Buffer.from(jsonContent, 'utf8');
            const newTotalLength = 12 + 8 + newJsonBuffer.length;

            // 处理BIN块（如果存在）
            let binBuffer = Buffer.alloc(0);
            if (jsonStart + jsonLength + 8 <= glbBuffer.length) {
                const binLength = glbBuffer.readUInt32LE(jsonStart + jsonLength);
                const binStart = jsonStart + jsonLength + 8;
                if (binStart + binLength <= glbBuffer.length) {
                    binBuffer = glbBuffer.slice(binStart, binStart + binLength);
                }
            }

            // 构建新的GLB文件
            const finalLength = 12 + 8 + newJsonBuffer.length + (binBuffer.length > 0 ? 8 + binBuffer.length : 0);
            const result = Buffer.alloc(finalLength);
            let offset = 0;

            // 写入头部
            result.writeUInt32LE(magic, offset); offset += 4;
            result.writeUInt32LE(version, offset); offset += 4;
            result.writeUInt32LE(finalLength, offset); offset += 4;

            // 写入JSON块
            result.writeUInt32LE(newJsonBuffer.length, offset); offset += 4;
            result.writeUInt32LE(jsonType, offset); offset += 4;
            newJsonBuffer.copy(result, offset); offset += newJsonBuffer.length;

            // 写入BIN块（如果存在）
            if (binBuffer.length > 0) {
                result.writeUInt32LE(binBuffer.length, offset); offset += 4;
                result.writeUInt32LE(0x004E4942, offset); offset += 4; // "BIN"
                binBuffer.copy(result, offset);
            }

            return result;

        } catch (error) {
            console.warn('GLB翻译失败:', error.message);
            return glbBuffer;
        }
    }

    /**
     * 翻译字符串
     * @param {string} text 原文本
     * @param {string[]} sortedKeys 排序后的翻译键
     * @param {Map} translateMap 翻译映射
     * @returns {string} 翻译后的文本
     */
    translateString(text, sortedKeys, translateMap) {
        let result = text;

        // 按长度从长到短进行替换，避免短字符串影响长字符串
        for (const key of sortedKeys) {
            const value = translateMap.get(key);
            if (value) {
                // 使用全局替换
                result = result.split(key).join(value);
            }
        }

        return result;
    }
}