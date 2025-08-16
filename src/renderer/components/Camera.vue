<template>
  <div class="camera-container">
    <a-row :gutter="[16, 16]" style="height: 100%">
      <!-- 左侧预览区域 -->
      <a-col :span="16">
        <div class="preview-box">
          <div class="video-wrapper" v-show="isPreviewActive" @click="handlePreviewClick">
            <video ref="videoRef" autoplay playsinline></video>
          </div>
          <div v-show="!isPreviewActive" class="empty-preview">
            <camera-outlined />
            <p>请选择并打开摄像头</p>
          </div>
        </div>
      </a-col>

      <!-- 右侧控制面板 -->
      <a-col :span="8">
        <a-card title="摄像头控制" :bordered="false">
          <!-- 设备选择区域 -->
          <div class="control-section">
            <div class="section-title">设备选择</div>
            <a-space direction="vertical" style="width: 100%">
              <a-space.compact style="width: 100%">
                <a-select v-model:value="selectedDevice" style="width: calc(100% - 32px)" placeholder="请选择摄像头"
                  :options="devices" :field-names="{ label: 'label', value: 'deviceId' }"
                  @change="handleDeviceChange" />
                <a-button type="link" @click="refreshDevices" :loading="refreshing">
                  <template #icon><redo-outlined /></template>
                </a-button>
              </a-space.compact>

              <a-space style="width: 100%">
                <a-button type="primary" :disabled="!selectedDevice || isPreviewActive" @click="startPreview">
                  打开预览
                </a-button>
                <a-button :disabled="!isPreviewActive" @click="stopPreview">
                  关闭预览
                </a-button>
              </a-space>
            </a-space>
          </div>

          <!-- 对焦控制区域 -->
          <div class="control-section" v-if="isPreviewActive">
            <div class="section-title">对焦控制</div>
            <a-space direction="vertical" style="width: 100%">
              <a-button @click="setAutoFocus" style="width: 100%">
                自动对焦
              </a-button>
              <template v-if="cameraInfo?.focusDistance !== undefined">
                <div>焦距调节:</div>
                <a-slider v-model:value="focusDistance" :min="0" :max="100" :step="1"
                  @change="handleFocusDistanceChange" />
              </template>
            </a-space>
          </div>

          <!-- 拍照控制区域 -->
          <div class="control-section" v-if="isPreviewActive">
            <div class="section-title">拍照控制</div>
            <a-button type="primary" style="width: 100%" @click="handleCapture">
              拍照
            </a-button>
          </div>

          <!-- 设备信息区域 -->
          <div class="control-section" v-if="cameraInfo">
            <div class="section-title">设备信息</div>
            <p>当前分辨率: {{ cameraInfo.width }}x{{ cameraInfo.height }}</p>
            <p>当前帧率: {{ cameraInfo.frameRate }} fps</p>
          </div>
        </a-card>
      </a-col>
    </a-row>

    <a-modal v-model:open="previewModalVisible" title="照片预览" :footer="null" width="800px">
      <div class="capture-preview">
        <img :src="capturedImage" alt="captured" v-if="capturedImage" />
        <div class="capture-actions">
          <a-space>
            <a-button @click="handleRetake">重拍</a-button>
            <a-button type="primary" @click="handleUpload" :loading="uploading">
              上传
            </a-button>
          </a-space>
        </div>
      </div>
    </a-modal>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onBeforeUnmount } from 'vue';
import { message, Modal } from 'ant-design-vue';
import { RedoOutlined, CameraOutlined } from '@ant-design/icons-vue';
import { CameraController } from '../utils/camera';
import axios from 'axios';

const videoRef = ref(null);
const devices = ref([]);
const selectedDevice = ref('');
const isPreviewActive = ref(false);
const cameraInfo = ref(null);
const focusDistance = ref(50);
const previewModalVisible = ref(false);
const capturedImage = ref('');
const uploading = ref(false);
const refreshing = ref(false);

const cameraController = new CameraController();

// 初始化：获取可用的摄像头设备
const initDevices = async () => {
  await refreshDevices();
};

// 刷新设备列表
const refreshDevices = async () => {
  if (refreshing.value) return;
  refreshing.value = true;
  try {
    devices.value = await cameraController.getDevices();
    // 如果当前选中的设备不在列表中，清除选择
    if (selectedDevice.value && !devices.value.find(d => d.deviceId === selectedDevice.value)) {
      selectedDevice.value = '';
    }
    message.success('已刷新设备列表');
  } catch (error) {
    message.error('获取摄像头列表失败');
  } finally {
    refreshing.value = false;
  }
};

// 开启预览
const startPreview = async () => {
  try {
    const { settings, capabilities } = await cameraController.startPreview(
      selectedDevice.value,
      videoRef.value
    );

    isPreviewActive.value = true;
    cameraInfo.value = {
      width: settings.width,
      height: settings.height,
      frameRate: settings.frameRate,
      focusDistance: settings.focusDistance
    };
  } catch (error) {
    message.error('打开摄像头失败');
  }
};

// 关闭预览
const stopPreview = () => {
  cameraController.stopPreview();
  isPreviewActive.value = false;
  cameraInfo.value = null;
};

// 处理设备选择变更
const handleDeviceChange = (value) => {
  if (isPreviewActive.value) {
    stopPreview();
  }
  selectedDevice.value = value;
};

// 检查摄像头功能支持
const checkFeatureSupport = (feature) => {
  const capabilities = cameraController.getCapabilities();
  if (!capabilities) {
    Modal.warning({
      title: '不支持的功能',
      content: '当前摄像头不支持获取功能信息',
    });
    return false;
  }

  const supportMap = {
    focus: capabilities.focusMode?.includes('manual'),
    autoFocus: capabilities.focusMode?.includes('continuous'),
    focusDistance: !!capabilities.focusDistance,
  };

  if (!supportMap[feature]) {
    Modal.warning({
      title: '不支持的功能',
      content: `当前摄像头不支持${feature === 'focus' ? '手动对焦' :
        feature === 'autoFocus' ? '自动对焦' : '焦距调节'}`,
    });
    return false;
  }

  return true;
};

// 处理预览画面点击（手动对焦）
const handlePreviewClick = async (event) => {
  if (!checkFeatureSupport('focus')) return;

  // 获取视频元素
  const video = videoRef.value;
  if (!video) return;

  // 获取点击的相对坐标
  const rect = video.getBoundingClientRect();
  const scaleX = video.videoWidth / rect.width;
  const scaleY = video.videoHeight / rect.height;
  
  // 计算在视频实际分辨率下的坐标
  const x = (event.clientX - rect.left) * scaleX;
  const y = (event.clientY - rect.top) * scaleY;

  try {
    await cameraController.setFocus(x, y, video.videoWidth, video.videoHeight);
    message.success('已设置对焦点');
  } catch (error) {
    Modal.error({
      title: '设置对焦点失败',
      content: error.message || '请检查摄像头状态后重试',
    });
  }
};

// 设置自动对焦
const setAutoFocus = async () => {
  if (!checkFeatureSupport('autoFocus')) return;

  try {
    await cameraController.setAutoFocus();
    message.success('已切换到自动对焦');
  } catch (error) {
    Modal.error({
      title: '切换自动对焦失败',
      content: error.message || '请检查摄像头状态后重试',
    });
  }
};

// 处理焦距调节
const handleFocusDistanceChange = async (value) => {
  if (!checkFeatureSupport('focusDistance')) return;

  try {
    await cameraController.setFocusDistance(value);
  } catch (error) {
    Modal.error({
      title: '调节焦距失败',
      content: error.message || '请检查摄像头状态后重试',
    });
  }
};

// 拍照
const handleCapture = () => {
  capturedImage.value = cameraController.takePhoto(videoRef.value);
  previewModalVisible.value = true;
};

// 重拍
const handleRetake = () => {
  previewModalVisible.value = false;
  capturedImage.value = '';
};

// 上传
const handleUpload = async () => {
  if (!capturedImage.value) return;

  uploading.value = true;
  try {
    const response = await axios.post('/uploadCapture', {
      image: capturedImage.value
    });
    message.success('上传成功');
    previewModalVisible.value = false;
    capturedImage.value = '';
  } catch (error) {
    message.error('上传失败');
  } finally {
    uploading.value = false;
  }
};

// 生命周期钩子
onMounted(() => {
  initDevices();
});

onBeforeUnmount(() => {
  if (isPreviewActive.value) {
    stopPreview();
  }
});
</script>

<style scoped>
.camera-container {
  height: 100vh;
  padding: 16px;
  background: #f0f0f0;
}

.preview-box {
  height: 100%;
  background: #fff;
  border-radius: 8px;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.video-wrapper {
  width: 100%;
  height: 100%;
  background-color: #000;
  cursor: crosshair;
  display: flex;
  align-items: center;
  justify-content: center;
}

.video-wrapper video {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}

.empty-preview {
  text-align: center;
  color: #999;
}

.empty-preview .anticon {
  font-size: 48px;
  margin-bottom: 16px;
}

.control-section {
  margin-bottom: 24px;
}

.section-title {
  font-size: 14px;
  color: #666;
  margin-bottom: 8px;
}

.capture-preview {
  text-align: center;
}

.capture-preview img {
  max-width: 100%;
  margin-bottom: 20px;
}

.capture-actions {
  margin-top: 20px;
}
</style>
