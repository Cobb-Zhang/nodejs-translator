#!/usr/bin/env node

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import chalk from 'chalk';
import cron from 'node-cron';
import { TranslateFactory } from './src/TranslateFactory.js';
import { AITranslateService } from './src/services/AITranslateService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * 定时翻译调度器
 */
class TranslateScheduler {
    constructor() {
        this.config = this.loadConfig();
        this.aiService = new AITranslateService(this.config.ai);
        this.isRunning = false;
    }

    /**
     * 加载配置文件
     */
    loadConfig() {
        try {
            const configPath = path.join(__dirname, 'config.json');
            const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

            // 从环境变量加载敏感信息
            if (process.env.OPENAI_API_KEY) {
                config.ai.apiKey = process.env.OPENAI_API_KEY;
            }
            if (process.env.OPENAI_BASE_URL) {
                config.ai.baseURL = process.env.OPENAI_BASE_URL;
            }

            return config;
        } catch (error) {
            console.error(chalk.red('配置文件加载失败:'), error.message);
            process.exit(1);
        }
    }

    /**
     * 加载调度配置
     */
    loadScheduleConfig() {
        try {
            const schedulePath = path.join(__dirname, 'schedule.json');
            if (fs.existsSync(schedulePath)) {
                return JSON.parse(fs.readFileSync(schedulePath, 'utf8'));
            }
        } catch (error) {
            console.warn(chalk.yellow('调度配置文件加载失败，使用默认配置'));
        }

        // 默认配置
        return {
            enabled: true,
            cron: '0 2 * * *', // 每天凌晨2点执行
            watchDirectory: './input',
            outputDirectory: './output',
            targetLanguages: ['English'],
            options: {
                processSubdirectories: true,
                backupOriginal: true,
                cleanupAfterDays: 7
            }
        };
    }

    /**
     * 扫描目录中的FineReport文件
     */
    scanForFiles(directory) {
        const files = [];

        try {
            const entries = fs.readdirSync(directory, { withFileTypes: true });

            for (const entry of entries) {
                const fullPath = path.join(directory, entry.name);

                if (entry.isDirectory() && this.scheduleConfig.options.processSubdirectories) {
                    files.push(...this.scanForFiles(fullPath));
                } else if (entry.isFile() && this.isFineReportFile(entry.name)) {
                    files.push(fullPath);
                }
            }
        } catch (error) {
            console.warn(chalk.yellow(`扫描目录失败: ${directory}`), error.message);
        }

        return files;
    }

    /**
     * 检查是否为FineReport文件
     */
    isFineReportFile(filename) {
        const ext = path.extname(filename).toLowerCase();
        return ['.cpt', '.frm', '.glb'].includes(ext);
    }

    /**
     * 执行翻译任务
     */
    async executeTranslation() {
        if (this.isRunning) {
            console.log(chalk.yellow('翻译任务正在运行中，跳过本次执行'));
            return;
        }

        this.isRunning = true;
        console.log(chalk.blue(`开始定时翻译任务 - ${new Date().toISOString()}`));

        try {
            const inputDir = this.scheduleConfig.watchDirectory;
            const outputDir = this.scheduleConfig.outputDirectory;

            // 确保输出目录存在
            fs.mkdirSync(outputDir, { recursive: true });

            // 扫描文件
            const files = this.scanForFiles(inputDir);
            console.log(chalk.green(`发现 ${files.length} 个FineReport文件`));

            if (files.length === 0) {
                console.log(chalk.gray('没有发现需要翻译的文件'));
                return;
            }

            // 处理每个文件
            const results = [];
            for (const file of files) {
                for (const language of this.scheduleConfig.targetLanguages) {
                    try {
                        console.log(chalk.blue(`翻译文件: ${file} -> ${language}`));

                        const result = await this.translateFile(file, language, outputDir);

                        results.push({
                            file,
                            language,
                            success: true,
                            outputFile: result.outputFile
                        });

                        console.log(chalk.green(`✓ 翻译完成: ${result.outputFile}`));
                    } catch (error) {
                        console.error(chalk.red(`✗ 翻译失败: ${file} -> ${language}`), error.message);
                        results.push({
                            file,
                            language,
                            success: false,
                            error: error.message
                        });
                    }
                }
            }

            // 生成报告
            this.generateReport(results);

            // 清理旧文件
            if (this.scheduleConfig.options.cleanupAfterDays > 0) {
                this.cleanupOldFiles();
            }

        } catch (error) {
            console.error(chalk.red('定时翻译任务执行失败:'), error.message);
        } finally {
            this.isRunning = false;
            console.log(chalk.blue(`定时翻译任务结束 - ${new Date().toISOString()}`));
        }
    }

    /**
     * 生成翻译报告
     */
    generateReport(results) {
        const reportDir = './reports';
        fs.mkdirSync(reportDir, { recursive: true });

        const report = {
            timestamp: new Date().toISOString(),
            total: results.length,
            successful: results.filter(r => r.success).length,
            failed: results.filter(r => !r.success).length,
            results: results
        };

        const reportFile = path.join(reportDir, `translate-report-${Date.now()}.json`);
        fs.writeFileSync(reportFile, JSON.stringify(report, null, 2));

        console.log(chalk.green(`翻译报告已生成: ${reportFile}`));
        console.log(chalk.cyan(`总计: ${report.total}, 成功: ${report.successful}, 失败: ${report.failed}`));
    }

    /**
     * 翻译单个文件
     */
    async translateFile(filePath, targetLanguage, outputDir) {
        // 检查文件格式
        if (!TranslateFactory.isSupportedFormat(filePath)) {
            throw new Error(`不支持的文件格式: ${filePath}`);
        }

        // 创建翻译器
        const translator = TranslateFactory.createTranslator(filePath, this.config, this.aiService);

        // 生成输出文件路径
        const fileName = path.basename(filePath, path.extname(filePath));
        const ext = path.extname(filePath);
        const outputFile = path.join(outputDir, `${fileName}_${targetLanguage}${ext}`);

        // 执行翻译
        await translator.translate(filePath, outputFile, targetLanguage);

        return { outputFile };
    }

    /**
     * 清理旧文件
     */
    cleanupOldFiles() {
        try {
            const reportDir = './reports';
            const cutoffTime = Date.now() - (this.scheduleConfig.options.cleanupAfterDays * 24 * 60 * 60 * 1000);

            if (fs.existsSync(reportDir)) {
                const files = fs.readdirSync(reportDir);
                let cleanedCount = 0;

                for (const file of files) {
                    const filePath = path.join(reportDir, file);
                    const stats = fs.statSync(filePath);

                    if (stats.mtime.getTime() < cutoffTime) {
                        fs.unlinkSync(filePath);
                        cleanedCount++;
                    }
                }

                if (cleanedCount > 0) {
                    console.log(chalk.gray(`清理了 ${cleanedCount} 个过期报告文件`));
                }
            }
        } catch (error) {
            console.warn(chalk.yellow('清理旧文件失败:'), error.message);
        }
    }

    /**
     * 启动调度器
     */
    start() {
        this.scheduleConfig = this.loadScheduleConfig();

        if (!this.scheduleConfig.enabled) {
            console.log(chalk.yellow('定时翻译已禁用'));
            return;
        }

        console.log(chalk.green('启动定时翻译调度器'));
        console.log(chalk.cyan(`调度表达式: ${this.scheduleConfig.cron}`));
        console.log(chalk.cyan(`监控目录: ${this.scheduleConfig.watchDirectory}`));
        console.log(chalk.cyan(`输出目录: ${this.scheduleConfig.outputDirectory}`));
        console.log(chalk.cyan(`目标语言: ${this.scheduleConfig.targetLanguages.join(', ')}`));

        // 验证cron表达式
        if (!cron.validate(this.scheduleConfig.cron)) {
            console.error(chalk.red('无效的cron表达式:'), this.scheduleConfig.cron);
            return;
        }

        // 启动定时任务
        const task = cron.schedule(this.scheduleConfig.cron, () => {
            this.executeTranslation();
        }, {
            scheduled: false,
            timezone: 'Asia/Shanghai'
        });

        task.start();
        console.log(chalk.green('定时翻译调度器已启动'));

        // 处理进程信号
        process.on('SIGINT', () => {
            console.log(chalk.yellow('\n收到退出信号，正在停止调度器...'));
            task.destroy();
            console.log(chalk.green('调度器已停止'));
            process.exit(0);
        });

        // 保持进程运行
        process.stdin.resume();
    }

    /**
     * 立即执行一次翻译（用于测试）
     */
    async runOnce() {
        this.scheduleConfig = this.loadScheduleConfig();
        console.log(chalk.blue('执行一次性翻译任务'));
        await this.executeTranslation();
    }
}

// 命令行处理
if (import.meta.url === `file://${process.argv[1]}`) {
    const scheduler = new TranslateScheduler();

    const command = process.argv[2];

    switch (command) {
        case 'start':
            scheduler.start();
            break;
        case 'run':
            scheduler.runOnce().then(() => process.exit(0));
            break;
        case 'test':
            console.log(chalk.blue('测试模式：加载配置'));
            console.log(scheduler.loadScheduleConfig());
            break;
        default:
            console.log(chalk.cyan('使用方法:'));
            console.log('  node scheduler.js start  - 启动定时调度器');
            console.log('  node scheduler.js run    - 立即执行一次翻译');
            console.log('  node scheduler.js test   - 测试配置');
            break;
    }
}

export { TranslateScheduler };