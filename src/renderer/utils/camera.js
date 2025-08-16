// 摄像头控制工具类
export class CameraController {
    constructor() {
        this.stream = null;
        this.videoDevice = null;
        this.capabilities = null;
    }

    // 获取所有可用的摄像头设备
    async getDevices() {
        try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            return devices.filter(device => device.kind === 'videoinput');
        } catch (error) {
            console.error('获取摄像头设备失败:', error);
            throw error;
        }
    }

    // 开启摄像头预览
    async startPreview(deviceId, videoElement) {
        try {
            const constraints = {
                video: {
                    deviceId: deviceId ? { exact: deviceId } : undefined,
                    advanced: [{
                        focusMode: "continuous"
                    }]
                }
            };

            this.stream = await navigator.mediaDevices.getUserMedia(constraints);
            this.videoDevice = this.stream.getVideoTracks()[0];
            this.capabilities = this.videoDevice.getCapabilities();
            videoElement.srcObject = this.stream;
            return {
                capabilities: this.capabilities,
                settings: this.videoDevice.getSettings()
            };
        } catch (error) {
            console.error('开启摄像头预览失败:', error);
            throw error;
        }
    }

    // 关闭摄像头预览
    stopPreview() {
        if (this.stream) {
            this.stream.getTracks().forEach(track => track.stop());
            this.stream = null;
            this.videoDevice = null;
            this.capabilities = null;
        }
    }

    // 获取当前设备的功能支持信息
    getCapabilities() {
        return this.capabilities;
    }

    // 手动聚焦
    async setFocus(x, y, videoWidth, videoHeight) {
        if (!this.videoDevice) return;
        
        try {
            const capabilities = this.videoDevice.getCapabilities();
            if (!capabilities.focusMode?.includes('manual')) {
                throw new Error('当前摄像头不支持手动对焦');
            }

            // 将点击坐标转换为标准化的值（0-1之间）
            const normalizedX = x / videoWidth;
            const normalizedY = y / videoHeight;

            await this.videoDevice.applyConstraints({
                advanced: [{
                    focusMode: 'manual',
                    // 设置对焦点区域
                    pointOfInterest: { x: normalizedX, y: normalizedY }
                }]
            });
        } catch (error) {
            console.error('设置焦点失败:', error);
            throw error;
        }
    }

    // 设置焦距
    async setFocusDistance(distance) {
        if (!this.videoDevice) return;
        
        try {
            const capabilities = this.videoDevice.getCapabilities();
            if (!capabilities.focusDistance) {
                return;
            }

            await this.videoDevice.applyConstraints({
                advanced: [{
                    focusMode: "manual",
                    focusDistance: distance
                }]
            });
        } catch (error) {
            console.error('设置焦距失败:', error);
            throw error;
        }
    }

    // 自动聚焦
    async setAutoFocus() {
        if (!this.videoDevice) return;
        
        try {
            await this.videoDevice.applyConstraints({
                advanced: [{
                    focusMode: "continuous"
                }]
            });
        } catch (error) {
            console.error('设置自动对焦失败:', error);
            throw error;
        }
    }

    // 拍照
    takePhoto(videoElement) {
        const canvas = document.createElement('canvas');
        canvas.width = videoElement.videoWidth;
        canvas.height = videoElement.videoHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(videoElement, 0, 0);
        return canvas.toDataURL('image/jpeg');
    }
}
