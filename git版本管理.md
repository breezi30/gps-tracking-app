# Git版本管理

本文档详细介绍如何在Trae IDE中使用Git对GPS定位应用进行版本管理。

## 一、初始化Git仓库

1. **在Trae中打开项目**：
   - 打开Trae IDE，加载您的GPS定位应用项目
2. **初始化Git仓库**：
   - 打开终端（在Trae中可以使用内置终端）
   - 导航到项目根目录
   - 运行以下命令：
     ```bash
     git init
     ```

## 二、配置Git

1. **设置用户信息**：
   ```bash
   git config --global user.name "Your Name"
   git config --global user.email "your.email@example.com"
   ```
2. **创建.gitignore文件**：
   - 在项目根目录创建`.gitignore`文件，添加不需要版本控制的文件和目录：
     ```
     # 依赖项
     node_modules/
     npm-debug.log*
     yarn-debug.log*
     yarn-error.log*

     # 构建产物
     build/
     dist/
     *.apk

     # 环境变量
     .env

     # IDE文件
     .idea/
     .vscode/
     *.swp
     *.swo

     # Android
     android/build/
     android/app/build/
     android/.gradle/
     ```

## 三、添加文件到版本控制

1. **查看文件状态**：
   ```bash
   git status
   ```
2. **添加文件**：
   ```bash
   # 添加所有文件
   git add .

   # 或添加特定文件
   git add server.js routes/ android/
   ```
3. **提交更改**：
   ```bash
   git commit -m "Initial commit: GPS tracking app"
   ```

## 四、远程仓库操作

1. **创建GitHub仓库**：
   - 登录GitHub
   - 创建新仓库（例如：`gps-tracking-app`）
   - 复制仓库URL
   - **关联远程仓库**：
   ```bash
   git remote add origin https://github.com/your-username/gps-tracking-app.gitg
   ```
2. **推送到远程仓库**：
   ```bash
   git push -u origin main
   ```

## 五、日常开发操作

1. **查看状态**：
   ```bash
   git status
   ```
2. **添加更改**：
   ```bash
   git add .
   ```
3. **提交更改**：
   ```bash
   git commit -m "Update: Add feature X"
   ```
4. **推送更改**：
   ```bash
   git push
   ```

## 六、分支管理

1. **创建分支**：
   ```bash
   git checkout -b feature-branch
   ```
2. **切换分支**：
   ```bash
   git checkout master
   ```
3. **合并分支**：
   ```bash
   # 在master分支上
   git merge feature-branch
   ```

## 七、Trae中的Git集成

Trae IDE可能提供了Git集成功能，您可以：

1. **使用内置Git工具**：
   - 查看Trae的工具栏或菜单，寻找Git相关选项
   - 使用图形界面进行提交、推送等操作
2. **使用终端**：
   - Trae内置的终端可以直接执行Git命令
   - 与命令行操作方式相同

## 八、常见问题解决

1. **权限问题**：
   - 确保您有GitHub仓库的访问权限
   - 配置SSH密钥或使用个人访问令牌
2. **文件冲突**：
   - 当多人协作时，可能会出现文件冲突
   - 使用`git merge`或`git rebase`解决冲突
3. **提交历史管理**：
   - 使用`git log`查看提交历史
   - 使用`git reset`或`git revert`管理提交

## 九、Git命令速查表

| 命令                        | 功能         |
| ------------------------- | ---------- |
| `git init`                | 初始化Git仓库   |
| `git status`              | 查看文件状态     |
| `git add .`               | 添加所有文件到暂存区 |
| `git commit -m "message"` | 提交更改       |
| `git push`                | 推送到远程仓库    |
| `git pull`                | 从远程仓库拉取    |
| `git branch`              | 查看分支       |
| `git checkout branch`     | 切换分支       |
| `git merge branch`        | 合并分支       |
| `git log`                 | 查看提交历史     |
| `git remote -v`           | 查看远程仓库     |

通过以上步骤，您可以在Trae中使用Git对GPS定位应用进行版本管理，方便团队协作和代码备份。如果您在操作过程中遇到具体问题，请随时参考Git官方文档或寻求帮助。
