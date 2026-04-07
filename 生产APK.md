# Android应用安装与运行指南

## 应用位置
Android应用位于 `c:\Users\Asus\Documents\trae_projects\GPS0407\android` 目录下。

## 方法一：使用Android Studio安装
### 适用于Android Studio Panda3版本
1. 打开Android Studio Panda3
2. 在欢迎界面中，点击 "Open" 按钮
3. 导航到 `c:\Users\Asus\Documents\trae_projects\GPS0407\android` 目录并选择该文件夹
4. 点击 "OK" 打开项目
5. 等待项目同步完成（首次打开可能需要较长时间）

#### 使用真实设备安装
6. 连接Android设备到电脑（需要开启开发者模式和USB调试）
7. 在顶部工具栏中，点击绿色的运行按钮（三角形图标）或使用快捷键 Shift+F10
8. 在弹出的 "Select Deployment Target" 窗口中，选择您连接的设备
9. 点击 "OK" 开始安装应用

#### 使用虚拟设备（AVD）安装和测试
6. **创建虚拟设备**：
   - 在顶部工具栏中，点击 "Device Manager" 按钮（手机图标）或使用快捷键 Ctrl+Shift+A 并搜索 "Device Manager"
   - 在 "Device Manager" 窗口中，点击 "Create device" 按钮
   - 选择一个设备类型（如 "Pixel 6"），点击 "Next"
   - 选择一个系统镜像（建议选择最新的Android版本），点击 "Download" 下载（如果未下载）
   - 下载完成后，点击 "Next"
   - 配置虚拟设备名称和其他选项，点击 "Finish"

7. **启动虚拟设备**：
   - 在 "Device Manager" 窗口中，找到您创建的虚拟设备，点击 "Launch this AVD in the emulator"
   - 等待虚拟设备启动完成（首次启动可能需要较长时间）

8. **运行应用到虚拟设备**：
   - 在顶部工具栏中，点击绿色的运行按钮（三角形图标）或使用快捷键 Shift+F10
   - 在弹出的 "Select Deployment Target" 窗口中，选择您的虚拟设备
   - 点击 "OK" 开始安装应用

### 适用于其他Android Studio版本
1. 打开Android Studio
2. 选择 "Open an existing project"
3. 导航到 `c:\Users\Asus\Documents\trae_projects\GPS0407\android` 目录并打开
4. 等待项目同步完成

#### 使用真实设备安装
5. 连接Android设备到电脑（需要开启开发者模式和USB调试）
6. 点击运行按钮（绿色三角形）或使用快捷键 Shift+F10
7. 选择您的设备并点击 "OK" 开始安装

#### 使用虚拟设备（AVD）安装和测试
5. **创建虚拟设备**：
   - 在顶部工具栏中，点击 "AVD Manager" 按钮（手机图标）
   - 点击 "Create Virtual Device"
   - 选择一个设备类型，点击 "Next"
   - 选择一个系统镜像，下载并安装
   - 配置虚拟设备名称和其他选项，点击 "Finish"

6. **启动虚拟设备**：
   - 在 "AVD Manager" 窗口中，找到您创建的虚拟设备，点击 "Play" 按钮

7. **运行应用到虚拟设备**：
   - 点击运行按钮（绿色三角形）或使用快捷键 Shift+F10
   - 选择您的虚拟设备并点击 "OK" 开始安装

## 方法二：使用命令行安装
1. 确保您的设备已连接到电脑并开启了USB调试
2. 打开命令行终端
3. 导航到 `c:\Users\Asus\Documents\trae_projects\GPS0407\android` 目录
4. 运行以下命令构建应用：
   ```
   ./gradlew assembleDebug
   ```
5. 构建完成后，APK文件会生成在 `app/build/outputs/apk/debug/` 目录
6. 使用adb命令安装APK：
   ```
   adb install app/build/outputs/apk/debug/app-debug.apk
   ```

## 运行应用
1. 安装完成后，在设备上找到 "GPS Tracking" 应用图标
2. 点击图标启动应用
3. 首次运行时，应用会请求位置权限，请授予权限
4. 点击 "开始追踪" 按钮开始后台定位
5. 可以在设置中调整上传频率和查看设备ID

## 注意事项
- 确保设备已开启GPS功能
- 应用需要后台位置权限才能在后台持续运行
- 首次运行时可能需要等待几秒钟让GPS定位初始化