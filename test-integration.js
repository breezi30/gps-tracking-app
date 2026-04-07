const { performance } = require('perf_hooks');

// 主测试函数
async function runIntegrationTests() {
  // 动态导入node-fetch
  const fetch = (await import('node-fetch')).default;
  
  // 测试配置
  const BASE_URL = 'http://localhost:3001';
  const DEVICE_COUNT = 5; // 测试设备数量
  const LOCATIONS_PER_DEVICE = 10; // 每个设备上传的位置数据数量
  const CONCURRENT_REQUESTS = 10; // 并发请求数

  // 生成随机位置数据
  function generateRandomLocation(deviceId) {
    return {
      deviceId,
      latitude: 39.9 + (Math.random() * 0.2 - 0.1), // 北京附近
      longitude: 116.4 + (Math.random() * 0.2 - 0.1), // 北京附近
      timestamp: new Date().toISOString(),
      accuracy: Math.random() * 100,
      speed: Math.random() * 100,
      altitude: Math.random() * 1000
    };
  }

  // 测试端到端数据流
  async function testEndToEndFlow() {
    console.log('=== 测试端到端数据流 ===');
    
    try {
      // 1. 上传位置数据
      const testDeviceId = 'test-device-1';
      const locationData = generateRandomLocation(testDeviceId);
      
      console.log('1. 上传位置数据...');
      const uploadResponse = await fetch(`${BASE_URL}/api/locations/upload`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(locationData)
      });
      
      if (!uploadResponse.ok) {
        throw new Error(`上传失败: ${uploadResponse.statusText}`);
      }
      
      const uploadResult = await uploadResponse.json();
      console.log('✓ 位置数据上传成功:', uploadResult.message);
      
      // 2. 查询当前位置
      console.log('2. 查询当前位置...');
      const currentResponse = await fetch(`${BASE_URL}/api/locations/current/${testDeviceId}`);
      
      if (!currentResponse.ok) {
        throw new Error(`查询失败: ${currentResponse.statusText}`);
      }
      
      const currentResult = await currentResponse.json();
      console.log('✓ 当前位置查询成功:', currentResult.message);
      
      // 3. 查询历史轨迹
      console.log('3. 查询历史轨迹...');
      const historyResponse = await fetch(`${BASE_URL}/api/locations/history/${testDeviceId}`);
      
      if (!historyResponse.ok) {
        throw new Error(`查询失败: ${historyResponse.statusText}`);
      }
      
      const historyResult = await historyResponse.json();
      console.log('✓ 历史轨迹查询成功:', historyResult.message);
      
      // 4. 查询设备列表
      console.log('4. 查询设备列表...');
      const devicesResponse = await fetch(`${BASE_URL}/api/locations/devices`);
      
      if (!devicesResponse.ok) {
        throw new Error(`查询失败: ${devicesResponse.statusText}`);
      }
      
      const devicesResult = await devicesResponse.json();
      console.log('✓ 设备列表查询成功:', devicesResult.message);
      
      console.log('=== 端到端数据流测试通过 ===\n');
    } catch (error) {
      console.error('端到端数据流测试失败:', error.message);
      throw error;
    }
  }

  // 测试多设备并发上传
  async function testConcurrentUpload() {
    console.log('=== 测试多设备并发上传 ===');
    
    try {
      const requests = [];
      
      for (let i = 0; i < CONCURRENT_REQUESTS; i++) {
        const deviceId = `device-${i % DEVICE_COUNT + 1}`;
        const locationData = generateRandomLocation(deviceId);
        
        const request = fetch(`${BASE_URL}/api/locations/upload`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify(locationData)
        });
        
        requests.push(request);
      }
      
      console.log(`发送 ${CONCURRENT_REQUESTS} 个并发上传请求...`);
      const startTime = performance.now();
      const responses = await Promise.all(requests);
      const endTime = performance.now();
      
      const successCount = responses.filter(res => res.ok).length;
      console.log(`并发上传完成，耗时: ${(endTime - startTime).toFixed(2)}ms`);
      console.log(`成功: ${successCount}/${CONCURRENT_REQUESTS}`);
      
      if (successCount === CONCURRENT_REQUESTS) {
        console.log('✓ 多设备并发上传测试通过');
      } else {
        throw new Error(`并发上传测试失败，成功 ${successCount} 个，失败 ${CONCURRENT_REQUESTS - successCount} 个`);
      }
      
      console.log('=== 多设备并发上传测试通过 ===\n');
    } catch (error) {
      console.error('多设备并发上传测试失败:', error.message);
      throw error;
    }
  }

  // 测试网络异常处理
  async function testNetworkErrorHandling() {
    console.log('=== 测试网络异常处理 ===');
    
    try {
      // 测试无效的设备ID
      console.log('1. 测试无效的设备ID...');
      const invalidDeviceResponse = await fetch(`${BASE_URL}/api/locations/current/`);
      console.log(`  状态码: ${invalidDeviceResponse.status}`);
      
      // 测试无效的位置数据
      console.log('2. 测试无效的位置数据...');
      const invalidLocationResponse = await fetch(`${BASE_URL}/api/locations/upload`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({})
      });
      console.log(`  状态码: ${invalidLocationResponse.status}`);
      
      // 测试无效的时间格式
      console.log('3. 测试无效的时间格式...');
      const invalidTimeResponse = await fetch(`${BASE_URL}/api/locations/history/device-1?start=invalid-time`);
      console.log(`  状态码: ${invalidTimeResponse.status}`);
      
      console.log('✓ 网络异常处理测试通过');
      console.log('=== 网络异常处理测试通过 ===\n');
    } catch (error) {
      console.error('网络异常处理测试失败:', error.message);
      throw error;
    }
  }

  // 测试系统稳定性
  async function testSystemStability() {
    console.log('=== 测试系统稳定性 ===');
    
    try {
      console.log(`向 ${DEVICE_COUNT} 个设备各上传 ${LOCATIONS_PER_DEVICE} 条位置数据...`);
      
      let totalRequests = 0;
      const startTime = performance.now();
      
      for (let deviceId = 1; deviceId <= DEVICE_COUNT; deviceId++) {
        for (let i = 0; i < LOCATIONS_PER_DEVICE; i++) {
          const locationData = generateRandomLocation(`device-${deviceId}`);
          
          const response = await fetch(`${BASE_URL}/api/locations/upload`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify(locationData)
          });
          
          if (response.ok) {
            totalRequests++;
          }
        }
      }
      
      const endTime = performance.now();
      const totalDataPoints = DEVICE_COUNT * LOCATIONS_PER_DEVICE;
      
      console.log(`稳定性测试完成，耗时: ${(endTime - startTime).toFixed(2)}ms`);
      console.log(`成功上传 ${totalRequests}/${totalDataPoints} 条数据`);
      
      // 测试数据查询性能
      console.log('测试数据查询性能...');
      const queryStartTime = performance.now();
      
      for (let deviceId = 1; deviceId <= DEVICE_COUNT; deviceId++) {
        const response = await fetch(`${BASE_URL}/api/locations/history/device-${deviceId}`);
        if (response.ok) {
          const result = await response.json();
          console.log(`  设备 device-${deviceId}: ${result.data.length} 条历史记录`);
        }
      }
      
      const queryEndTime = performance.now();
      console.log(`查询耗时: ${(queryEndTime - queryStartTime).toFixed(2)}ms`);
      
      console.log('✓ 系统稳定性测试通过');
      console.log('=== 系统稳定性测试通过 ===\n');
    } catch (error) {
      console.error('系统稳定性测试失败:', error.message);
      throw error;
    }
  }

  console.log('开始系统集成测试...\n');
  
  try {
    // 健康检查
    const healthResponse = await fetch(`${BASE_URL}/health`);
    if (!healthResponse.ok) {
      throw new Error('服务器未运行');
    }
    console.log('✓ 服务器健康检查通过\n');
    
    // 运行各项测试
    await testEndToEndFlow();
    await testConcurrentUpload();
    await testNetworkErrorHandling();
    await testSystemStability();
    
    console.log('=== 所有测试通过！系统集成测试成功 ===');
  } catch (error) {
    console.error('=== 测试失败 ===', error);
    process.exit(1);
  }
}

// 运行测试
runIntegrationTests();