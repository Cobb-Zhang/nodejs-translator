# FineReport 模板翻译器

AI 驱动的 FineReport 模板自动翻译工具，支持将中文模板翻译为多种语言。

## 功能特性

- 🚀 **自动提取中文**：智能识别模板文件中的中文文本
- 🤖 **AI 翻译**：集成 OpenAI API 进行高质量翻译
- 📦 **完整打包**：翻译后自动重新打包模板文件
- 🎯 **多格式支持**：支持 .cptx, .frmx, .vis, .cpt, .frm 格式
- 🎨 **GLB 3D 模型**：支持 3D 模型文件中的文本翻译
- 💾 **翻译缓存**：避免重复翻译，提高效率
- 🔧 **命令行工具**：简单易用的 CLI 界面

## 安装

```bash
# 克隆项目
git clone <repository-url>
cd nodejs-translator

# 安装依赖
npm install

# 全局安装（可选）
npm install -g .
```

## 配置

### 1. 设置 AI API

```bash
# 使用命令行配置
report-translator config -k your-api-key -u https://api.openai.com/v1

# 或者直接编辑 config.json
```

### 2. 环境变量

```bash
export OPENAI_API_KEY="your-api-key"
export OPENAI_BASE_URL="https://api.openai.com/v1"
```

## 使用方法

### 翻译模板文件

```bash
# 基本翻译
report-translator translate template.cptx

# 指定输出文件和语言
report-translator translate template.cptx -o template_en.cptx -l English

# 跳过 GLB 文件翻译
report-translator translate template.cptx --no-glb

# 使用翻译缓存
report-translator translate template.cptx --cache ./cache.json
```

### 分析模板文件

```bash
# 分析中文文本
report-translator analyze template.cptx

# 保存分析结果
report-translator analyze template.cptx -o analysis.json
```

### 配置管理

```bash
# 查看帮助
report-translator --help

# 配置 AI 服务
report-translator config -p openai -k your-key -m gpt-4
```

## 支持的文件格式

| 格式 | 描述 | 支持状态 |
|------|------|----------|
| .cptx | FineReport 报表模板 (ZIP) | ✅ |
| .frmx | FineReport 表单模板 (ZIP) | ✅ |
| .vis | FineReport 可视化模板 (ZIP) | ✅ |
| .cpt | FineReport 报表模板 (XML) | ✅ |
| .frm | FineReport 表单模板 (XML) | ✅ |

## 支持的翻译语言

- English
- Japanese
- Korean
- French
- German
- Spanish
- Portuguese
- Russian

## 配置文件说明

### config.json

```json
{
  "ai": {
    "provider": "openai",        // AI 提供商
    "apiKey": "",               // API 密钥
    "baseURL": "",              // API 基础 URL
    "model": "gpt-3.5-turbo",   // 模型名称
    "batchSize": 20,            // 批处理大小
    "delayMs": 1000             // 请求延迟
  },
  "translate": {
    "defaultLanguage": "English",  // 默认目标语言
    "options": {
      "translateGlb": true,        // 是否翻译 GLB 文件
      "preserveFormatting": true,  // 保持格式
      "enableCache": true          // 启用缓存
    }
  }
}
```

## 项目结构

```
nodejs-translator/
├── src/
│   ├── translators/           # 翻译器实现
│   │   ├── AbstractTemplateTranslator.js
│   │   ├── ZipFileTranslator.js
│   │   └── XMLFileTranslator.js
│   ├── services/              # 服务层
│   │   └── AITranslateService.js
│   ├── utils/                 # 工具类
│   │   └── TranslateUtils.js
│   └── TranslateFactory.js    # 翻译器工厂
├── index.js                   # 主程序入口
├── package.json
├── config.json               # 配置文件
└── README.md
```

## 开发

### 核心类说明

- **TranslateFactory**: 根据文件类型创建对应的翻译器
- **ZipFileTranslator**: 处理 ZIP 格式的模板文件
- **XMLFileTranslator**: 处理 XML 格式的模板文件
- **AITranslateService**: AI 翻译服务封装
- **TranslateUtils**: 中文提取和文本处理工具

### 扩展新的 AI 提供商

```javascript
// 在 AITranslateService.js 中添加新的提供商
switch (this.config.provider) {
    case 'openai':
        // OpenAI 实现
        break;
    case 'claude':
        // Claude 实现
        break;
    case 'your-provider':
        // 你的实现
        break;
}
```

## 常见问题

### Q: 翻译质量不佳怎么办？
A: 可以尝试使用更强的模型（如 gpt-4）或调整提示词。

### Q: API 请求频率限制？
A: 在配置中增加 `delayMs` 延迟时间或减少 `batchSize` 批处理大小。

### Q: GLB 文件解析失败？
A: 可以使用 `--no-glb` 参数跳过 GLB 文件翻译。

## 许可证

MIT License

## 贡献

欢迎提交 Issue 和 Pull Request！