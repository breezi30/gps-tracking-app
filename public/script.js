// 全局变量
let map;
let currentDevice = null;
let markers = [];
let polyline = null;

// 初始化地图
function initMap() {
    // 创建地图实例，中心点设为中国北京
    map = L.map('map').setView([39.9042, 116.4074], 12);
    
    // 添加底图图层
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }).addTo(map);
}

// 获取设备列表
async function getDevices() {
    try {
        const response = await fetch('/api/locations/devices');
        if (!response.ok) {
            throw new Error('Failed to fetch devices');
        }
        const data = await response.json();
        return data.data;
    } catch (error) {
        console.error('Error fetching devices:', error);
        return [];
    }
}

// 渲染设备列表
function renderDeviceList(devices) {
    const deviceList = document.getElementById('deviceList');
    deviceList.innerHTML = '';
    
    if (devices.length === 0) {
        deviceList.innerHTML = '<p class="text-center text-muted">暂无设备</p>';
        return;
    }
    
    devices.forEach(device => {
        const deviceItem = document.createElement('div');
        deviceItem.className = 'device-item';
        deviceItem.dataset.deviceId = device.deviceId;
        
        deviceItem.innerHTML = `
            <h4>${device.deviceName}</h4>
            <p>设备ID: ${device.deviceId}</p>
            <p>状态: ${device.status}</p>
        `;
        
        deviceItem.addEventListener('click', () => {
            selectDevice(device);
        });
        
        deviceList.appendChild(deviceItem);
    });
}

// 选择设备
function selectDevice(device) {
    // 移除之前选中设备的active类
    document.querySelectorAll('.device-item').forEach(item => {
        item.classList.remove('active');
    });
    
    // 添加当前选中设备的active类
    document.querySelector(`.device-item[data-device-id="${device.deviceId}"]`).classList.add('active');
    
    currentDevice = device;
    updateDeviceInfo(device);
}

// 更新设备信息
function updateDeviceInfo(device) {
    const deviceInfo = document.getElementById('deviceInfo');
    deviceInfo.innerHTML = `
        <h4>${device.deviceName}</h4>
        <p>设备ID: ${device.deviceId}</p>
        <p>状态: ${device.status}</p>
        <p>创建时间: ${new Date(device.createdAt).toLocaleString()}</p>
        <p>更新时间: ${new Date(device.updatedAt).toLocaleString()}</p>
    `;
}

// 显示当前位置
async function showCurrentLocation() {
    if (!currentDevice) {
        alert('请先选择一个设备');
        return;
    }
    
    try {
        const response = await fetch(`/api/locations/current/${currentDevice.deviceId}`);
        if (!response.ok) {
            throw new Error('Failed to fetch current location');
        }
        const data = await response.json();
        const location = data.data;
        
        // 清除之前的标记
        clearMarkers();
        
        // 添加新标记
        const marker = L.marker([location.latitude, location.longitude]).addTo(map);
        marker.bindPopup(`
            <b>${currentDevice.deviceName}</b><br>
            纬度: ${location.latitude}<br>
            经度: ${location.longitude}<br>
            时间: ${new Date(location.timestamp).toLocaleString()}<br>
            精度: ${location.accuracy}m<br>
            速度: ${location.speed}m/s<br>
            海拔: ${location.altitude}m
        `).openPopup();
        
        markers.push(marker);
        
        // 移动地图到当前位置
        map.setView([location.latitude, location.longitude], 15);
    } catch (error) {
        console.error('Error fetching current location:', error);
        alert('获取当前位置失败');
    }
}

// 显示历史轨迹
async function showHistoryTrack() {
    if (!currentDevice) {
        alert('请先选择一个设备');
        return;
    }
    
    const startDate = document.getElementById('startDate').value;
    const endDate = document.getElementById('endDate').value;
    
    try {
        let url = `/api/locations/history/${currentDevice.deviceId}`;
        if (startDate || endDate) {
            url += '?';
            if (startDate) url += `start=${startDate}&`;
            if (endDate) url += `end=${endDate}&`;
            url = url.slice(0, -1); // 移除最后一个&符号
        }
        
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error('Failed to fetch history track');
        }
        const data = await response.json();
        const locations = data.data;
        
        // 清除之前的标记和轨迹
        clearMarkers();
        clearPolyline();
        
        if (locations.length === 0) {
            alert('该时间段内无历史轨迹数据');
            return;
        }
        
        // 创建轨迹点数组
        const latlngs = locations.map(location => [location.latitude, location.longitude]);
        
        // 添加轨迹线
        polyline = L.polyline(latlngs, { color: 'blue' }).addTo(map);
        
        // 添加起点和终点标记
        const startMarker = L.marker(latlngs[0]).addTo(map);
        startMarker.bindPopup(`
            <b>起点</b><br>
            时间: ${new Date(locations[0].timestamp).toLocaleString()}
        `);
        
        const endMarker = L.marker(latlngs[latlngs.length - 1]).addTo(map);
        endMarker.bindPopup(`
            <b>终点</b><br>
            时间: ${new Date(locations[locations.length - 1].timestamp).toLocaleString()}
        `).openPopup();
        
        markers.push(startMarker, endMarker);
        
        // 调整地图视图以显示整个轨迹
        map.fitBounds(polyline.getBounds());
    } catch (error) {
        console.error('Error fetching history track:', error);
        alert('获取历史轨迹失败');
    }
}

// 清除标记
function clearMarkers() {
    markers.forEach(marker => map.removeLayer(marker));
    markers = [];
}

// 清除轨迹线
function clearPolyline() {
    if (polyline) {
        map.removeLayer(polyline);
        polyline = null;
    }
}

// 初始化应用
async function initApp() {
    initMap();
    
    // 加载设备列表
    const devices = await getDevices();
    renderDeviceList(devices);
    
    // 绑定事件
    document.getElementById('refreshDevices').addEventListener('click', async () => {
        const devices = await getDevices();
        renderDeviceList(devices);
    });
    
    document.getElementById('showCurrentLocation').addEventListener('click', showCurrentLocation);
    document.getElementById('showHistoryTrack').addEventListener('click', showHistoryTrack);
    
    // 设置默认时间范围为过去24小时
    const end = new Date();
    const start = new Date(end.getTime() - 24 * 60 * 60 * 1000);
    
    document.getElementById('startDate').value = start.toISOString().slice(0, 16);
    document.getElementById('endDate').value = end.toISOString().slice(0, 16);
}

// 页面加载完成后初始化应用
window.onload = initApp;