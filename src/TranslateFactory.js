import path from 'path';
import { ZipFileTranslator } from './translators/ZipFileTranslator.js';
import { XMLFileTranslator } from './translators/XMLFileTranslator.js';

/**
 * 翻译工厂类 - 对应Java的TranslateFactory
 * 根据文件类型创建相应的翻译器
 */
export class TranslateFactory {
    /**
     * 创建模板翻译器
     * @param {string} filePath 文件路径
     * @returns {AbstractTemplateTranslator} 翻译器实例
     */
    static createTemplateTranslator(filePath) {
        if (!filePath) {
            return new EmptyTemplateTranslator();
        }

        const extension = path.extname(filePath).toLowerCase();

        // ZIP格式文件 (.cptx, .frmx, .vis)
        if (['.cptx', '.frmx', '.vis'].includes(extension)) {
            return new ZipFileTranslator(filePath);
        }

        // XML格式文件 (.cpt, .frm)
        if (['.cpt', '.frm'].includes(extension)) {
            return new XMLFileTranslator(filePath);
        }

        // 不支持的格式
        return new UnsupportedTemplateTranslator(filePath);
    }

    /**
     * 检查文件格式是否支持
     * @param {string} filePath 文件路径
     * @returns {boolean} 是否支持
     */
    static isSupportedFormat(filePath) {
        if (!filePath) return false;

        const extension = path.extname(filePath).toLowerCase();
        return ['.cptx', '.frmx', '.vis', '.cpt', '.frm'].includes(extension);
    }

    /**
     * 获取文件类型描述
     * @param {string} filePath 文件路径
     * @returns {string} 文件类型描述
     */
    static getFileTypeDescription(filePath) {
        if (!filePath) return '未知';

        const extension = path.extname(filePath).toLowerCase();

        switch (extension) {
            case '.cptx':
                return 'FineReport 报表模板 (CPTX)';
            case '.frmx':
                return 'FineReport 表单模板 (FRMX)';
            case '.vis':
                return 'FineReport 可视化模板 (VIS)';
            case '.cpt':
                return 'FineReport 报表模板 (CPT)';
            case '.frm':
                return 'FineReport 表单模板 (FRM)';
            default:
                return '不支持的格式';
        }
    }
}

/**
 * 空模板翻译器 - 对应Java的EmptyTemplateTranslate
 */
class EmptyTemplateTranslator {
    constructor() {
        this.filePath = null;
    }

    async matchChinese() {
        return [];
    }

    async translateTemplate(targetPath, translateData, options = {}) {
        // 空操作
        console.log('空模板，无需翻译');
    }

    getFilePath() {
        return this.filePath;
    }

    getFileName() {
        return '';
    }

    getFileExtension() {
        return '';
    }
}

/**
 * 不支持的模板翻译器 - 对应Java的UnsupportedTemplateTranslate
 */
class UnsupportedTemplateTranslator {
    constructor(filePath) {
        this.filePath = filePath;
    }

    async matchChinese() {
        throw new Error(`不支持的文件格式: ${this.filePath}`);
    }

    async translateTemplate(targetPath, translateData, options = {}) {
        throw new Error(`不支持的文件格式: ${this.filePath}`);
    }

    getFilePath() {
        return this.filePath;
    }

    getFileName() {
        return path.basename(this.filePath);
    }

    getFileExtension() {
        return path.extname(this.filePath);
    }
}