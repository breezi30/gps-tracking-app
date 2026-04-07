const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const bodyParser = require('body-parser');
const mongoose = require('mongoose');
const https = require('https');
const fs = require('fs');
const crypto = require('crypto');

// 加载环境变量
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://localhost:27017/gps-tracking';

// 模拟模式数据存储
let mockDevices = [];
let mockLocations = [];
const useMockMode = true; // 直接使用模拟模式

// 缓存机制
const cache = {
  devices: null,
  devicesTimestamp: 0,
  locations: new Map(), // key: deviceId, value: { data: [], timestamp: 0 }
  currentLocations: new Map(), // key: deviceId, value: { data: {}, timestamp: 0 }
  cacheExpiry: 60000 // 缓存过期时间：1分钟
};

// 缓存工具函数
function getCachedData(key, deviceId = null) {
  if (deviceId) {
    const cacheKey = deviceId;
    const cached = cache[key].get(cacheKey);
    if (cached && (Date.now() - cached.timestamp) < cache.cacheExpiry) {
      return cached.data;
    }
    return null;
  } else {
    if (cache[key] && (Date.now() - cache[key + 'Timestamp']) < cache.cacheExpiry) {
      return cache[key];
    }
    return null;
  }
}

function setCachedData(key, data, deviceId = null) {
  if (deviceId) {
    const cacheKey = deviceId;
    cache[key].set(cacheKey, {
      data,
      timestamp: Date.now()
    });
  } else {
    cache[key] = data;
    cache[key + 'Timestamp'] = Date.now();
  }
}

// 加密解密工具
const ENCRYPTION_KEY = 'GPS1234567890ABC';

function decrypt(data) {
  try {
    const key = Buffer.from(ENCRYPTION_KEY, 'utf8');
    const decipher = crypto.createDecipheriv('aes-128-ecb', key, '');
    let decrypted = decipher.update(data, 'base64', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (error) {
    console.error('解密失败:', error);
    return null;
  }
}

// 请求限速机制
const rateLimit = {
  windowMs: 15 * 60 * 1000, // 15分钟窗口
  max: 100, // 每个IP限制100个请求
  requests: new Map() // key: IP, value: { count: number, resetTime: number }
};

// 限速中间件
const rateLimitMiddleware = (req, res, next) => {
  const ip = req.ip || req.connection.remoteAddress;
  
  if (!ip) {
    return next();
  }
  
  const now = Date.now();
  const requestInfo = rateLimit.requests.get(ip);
  
  if (requestInfo) {
    if (now < requestInfo.resetTime) {
      // 在时间窗口内
      if (requestInfo.count >= rateLimit.max) {
        return res.status(429).json({ message: '请求过于频繁，请稍后再试' });
      }
      // 增加计数
      rateLimit.requests.set(ip, {
        count: requestInfo.count + 1,
        resetTime: requestInfo.resetTime
      });
    } else {
      // 时间窗口已过，重置计数
      rateLimit.requests.set(ip, {
        count: 1,
        resetTime: now + rateLimit.windowMs
      });
    }
  } else {
    // 首次请求
    rateLimit.requests.set(ip, {
      count: 1,
      resetTime: now + rateLimit.windowMs
    });
  }
  
  next();
};

console.log('使用模拟模式');

// 中间件
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// 应用限速中间件到API路由
app.use('/api', rateLimitMiddleware);

// 静态文件服务
app.use(express.static('public'));

// 位置数据验证中间件
const validateLocationData = (req, res, next) => {
  const { deviceId, latitude, longitude, timestamp } = req.body;
  
  if (!deviceId || typeof deviceId !== 'string') {
    return res.status(400).json({ message: '设备ID不能为空且必须为字符串' });
  }
  
  if (typeof latitude !== 'number' || latitude < -90 || latitude > 90) {
    return res.status(400).json({ message: '纬度必须为-90到90之间的数字' });
  }
  
  if (typeof longitude !== 'number' || longitude < -180 || longitude > 180) {
    return res.status(400).json({ message: '经度必须为-180到180之间的数字' });
  }
  
  if (!timestamp || isNaN(new Date(timestamp).getTime())) {
    return res.status(400).json({ message: '时间戳不能为空且必须为有效日期' });
  }
  
  next();
};

// 位置数据上传
app.post('/api/locations/upload', validateLocationData, async (req, res) => {
  try {
    const { deviceId, latitude, longitude, timestamp, accuracy, speed, altitude } = req.body;
    
    if (useMockMode) {
      // 模拟模式：验证设备是否存在，不存在则创建
      let device = mockDevices.find(d => d.deviceId === deviceId);
      if (!device) {
        device = {
          deviceId,
          deviceName: `Device ${deviceId}`,
          status: 'active',
          createdAt: new Date(),
          updatedAt: new Date()
        };
        mockDevices.push(device);
      }
      
      // 创建位置记录
      const location = {
        deviceId,
        latitude,
        longitude,
        timestamp: new Date(timestamp),
        accuracy: accuracy || 0,
        speed: speed || 0,
        altitude: altitude || 0,
        createdAt: new Date()
      };
      
      mockLocations.push(location);
      return res.status(201).json({ message: '位置数据上传成功（模拟模式）', data: location });
    } else {
      // 正常模式：验证设备是否存在，不存在则创建
      let device = await Device.findOne({ deviceId });
      if (!device) {
        device = new Device({
          deviceId,
          deviceName: `Device ${deviceId}`,
          status: 'active'
        });
        await device.save();
      }
      
      // 创建位置记录
      const location = new Location({
        deviceId,
        latitude,
        longitude,
        timestamp: new Date(timestamp),
        accuracy: accuracy || 0,
        speed: speed || 0,
        altitude: altitude || 0
      });
      
      await location.save();
      return res.status(201).json({ message: '位置数据上传成功', data: location });
    }
  } catch (error) {
    console.error('位置数据上传失败:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

// 批量位置数据上传
app.post('/api/locations/upload/batch', async (req, res) => {
  try {
    let locations;
    
    // 检查是否为加密数据
    if (req.body.data) {
      // 解密数据
      const decryptedData = decrypt(req.body.data);
      if (!decryptedData) {
        return res.status(400).json({ message: '数据解密失败' });
      }
      
      try {
        const parsedData = JSON.parse(decryptedData);
        locations = parsedData.locations;
      } catch (error) {
        return res.status(400).json({ message: '数据格式错误' });
      }
    } else {
      // 非加密数据
      locations = req.body.locations;
    }
    
    if (!locations || !Array.isArray(locations)) {
      return res.status(400).json({ message: '位置数据数组不能为空' });
    }
    
    if (locations.length === 0) {
      return res.status(400).json({ message: '位置数据数组不能为空' });
    }
    
    if (useMockMode) {
      // 模拟模式：批量处理位置数据
      const savedLocations = [];
      
      for (const locationData of locations) {
        const { deviceId, latitude, longitude, timestamp, accuracy, speed, altitude } = locationData;
        
        // 验证数据
        if (!deviceId || typeof deviceId !== 'string') {
          continue;
        }
        if (typeof latitude !== 'number' || latitude < -90 || latitude > 90) {
          continue;
        }
        if (typeof longitude !== 'number' || longitude < -180 || longitude > 180) {
          continue;
        }
        if (!timestamp || isNaN(new Date(timestamp).getTime())) {
          continue;
        }
        
        // 验证设备是否存在，不存在则创建
        let device = mockDevices.find(d => d.deviceId === deviceId);
        if (!device) {
          device = {
            deviceId,
            deviceName: `Device ${deviceId}`,
            status: 'active',
            createdAt: new Date(),
            updatedAt: new Date()
          };
          mockDevices.push(device);
        }
        
        // 创建位置记录
        const location = {
          deviceId,
          latitude,
          longitude,
          timestamp: new Date(timestamp),
          accuracy: accuracy || 0,
          speed: speed || 0,
          altitude: altitude || 0,
          createdAt: new Date()
        };
        
        mockLocations.push(location);
        savedLocations.push(location);
      }
      
      // 清除相关缓存
      cache.devices = null;
      locations.forEach(location => {
        cache.currentLocations.delete(location.deviceId);
        cache.locations.delete(location.deviceId);
      });
      
      return res.status(201).json({ message: '批量位置数据上传成功（模拟模式）', data: savedLocations, count: savedLocations.length });
    } else {
      // 正常模式：批量处理位置数据
      const savedLocations = [];
      
      for (const locationData of locations) {
        const { deviceId, latitude, longitude, timestamp, accuracy, speed, altitude } = locationData;
        
        // 验证设备是否存在，不存在则创建
        let device = await Device.findOne({ deviceId });
        if (!device) {
          device = new Device({
            deviceId,
            deviceName: `Device ${deviceId}`,
            status: 'active'
          });
          await device.save();
        }
        
        // 创建位置记录
        const location = new Location({
          deviceId,
          latitude,
          longitude,
          timestamp: new Date(timestamp),
          accuracy: accuracy || 0,
          speed: speed || 0,
          altitude: altitude || 0
        });
        
        await location.save();
        savedLocations.push(location);
      }
      
      return res.status(201).json({ message: '批量位置数据上传成功', data: savedLocations, count: savedLocations.length });
    }
  } catch (error) {
    console.error('批量位置数据上传失败:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

// 当前位置查询
app.get('/api/locations/current/:deviceId', async (req, res) => {
  try {
    const { deviceId } = req.params;
    
    if (!deviceId || typeof deviceId !== 'string') {
      return res.status(400).json({ message: '设备ID不能为空且必须为字符串' });
    }
    
    // 尝试从缓存获取
    const cachedLocation = getCachedData('currentLocations', deviceId);
    if (cachedLocation) {
      return res.status(200).json({ message: '获取当前位置成功（缓存）', data: cachedLocation });
    }
    
    if (useMockMode) {
      // 模拟模式：查找设备最新位置
      const deviceLocations = mockLocations.filter(l => l.deviceId === deviceId);
      if (deviceLocations.length === 0) {
        return res.status(404).json({ message: '未找到设备位置数据（模拟模式）' });
      }
      
      // 按时间戳降序排序，取最新的位置
      const location = deviceLocations.sort((a, b) => b.timestamp - a.timestamp)[0];
      
      // 存入缓存
      setCachedData('currentLocations', location, deviceId);
      
      return res.status(200).json({ message: '获取当前位置成功（模拟模式）', data: location });
    } else {
      // 正常模式：查找设备最新位置
      const location = await Location.findOne({ deviceId })
        .sort({ timestamp: -1 })
        .exec();
      
      if (!location) {
        return res.status(404).json({ message: '未找到设备位置数据' });
      }
      
      // 存入缓存
      setCachedData('currentLocations', location, deviceId);
      
      return res.status(200).json({ message: '获取当前位置成功', data: location });
    }
  } catch (error) {
    console.error('获取当前位置失败:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

// 历史轨迹查询
app.get('/api/locations/history/:deviceId', async (req, res) => {
  try {
    const { deviceId } = req.params;
    const { start, end, limit = 1000 } = req.query;
    
    if (!deviceId || typeof deviceId !== 'string') {
      return res.status(400).json({ message: '设备ID不能为空且必须为字符串' });
    }
    
    // 验证limit参数
    const limitNum = parseInt(limit);
    if (isNaN(limitNum) || limitNum <= 0 || limitNum > 5000) {
      return res.status(400).json({ message: 'limit参数必须为1-5000之间的数字' });
    }
    
    if (useMockMode) {
      // 模拟模式：查找历史轨迹
      let deviceLocations = mockLocations.filter(l => l.deviceId === deviceId);
      
      // 添加时间范围过滤
      if (start) {
        const startDate = new Date(start);
        if (isNaN(startDate.getTime())) {
          return res.status(400).json({ message: '开始时间格式无效' });
        }
        deviceLocations = deviceLocations.filter(l => l.timestamp >= startDate);
      }
      if (end) {
        const endDate = new Date(end);
        if (isNaN(endDate.getTime())) {
          return res.status(400).json({ message: '结束时间格式无效' });
        }
        deviceLocations = deviceLocations.filter(l => l.timestamp <= endDate);
      }
      
      // 按时间戳升序排序，并限制返回数量
      const locations = deviceLocations
        .sort((a, b) => a.timestamp - b.timestamp)
        .slice(0, limitNum);
      
      return res.status(200).json({ message: '获取历史轨迹成功（模拟模式）', data: locations });
    } else {
      // 正常模式：构建查询条件
      const query = { deviceId };
      
      // 添加时间范围过滤
      if (start) {
        const startDate = new Date(start);
        if (isNaN(startDate.getTime())) {
          return res.status(400).json({ message: '开始时间格式无效' });
        }
        query.timestamp = { ...query.timestamp, $gte: startDate };
      }
      if (end) {
        const endDate = new Date(end);
        if (isNaN(endDate.getTime())) {
          return res.status(400).json({ message: '结束时间格式无效' });
        }
        query.timestamp = { ...query.timestamp, $lte: endDate };
      }
      
      // 按时间戳升序排序，并限制返回数量
      const locations = await Location.find(query)
        .sort({ timestamp: 1 })
        .limit(limitNum)
        .exec();
      
      return res.status(200).json({ message: '获取历史轨迹成功', data: locations });
    }
  } catch (error) {
    console.error('获取历史轨迹失败:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

// 设备列表查询
app.get('/api/locations/devices', async (req, res) => {
  try {
    // 尝试从缓存获取
    const cachedDevices = getCachedData('devices');
    if (cachedDevices) {
      return res.status(200).json({ message: '获取设备列表成功（缓存）', data: cachedDevices });
    }
    
    if (useMockMode) {
      // 模拟模式：返回模拟设备列表
      // 存入缓存
      setCachedData('devices', mockDevices);
      return res.status(200).json({ message: '获取设备列表成功（模拟模式）', data: mockDevices });
    } else {
      // 正常模式：返回数据库中的设备列表
      const devices = await Device.find().exec();
      // 存入缓存
      setCachedData('devices', devices);
      return res.status(200).json({ message: '获取设备列表成功', data: devices });
    }
  } catch (error) {
    console.error('获取设备列表失败:', error);
    return res.status(500).json({ message: '服务器内部错误' });
  }
});

// 健康检查
app.get('/health', (req, res) => {
  res.status(200).json({ message: '服务运行正常' });
});

// 启动服务器
if (process.env.USE_HTTPS === 'true') {
  try {
    // 读取SSL证书（生产环境）
    const options = {
      key: fs.readFileSync(process.env.SSL_KEY_PATH || './ssl/private.key'),
      cert: fs.readFileSync(process.env.SSL_CERT_PATH || './ssl/certificate.crt')
    };
    
    https.createServer(options, app).listen(PORT, () => {
      console.log(`服务器运行在 https://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('HTTPS配置错误，使用HTTP启动:', error);
    // 回退到HTTP
    app.listen(PORT, () => {
      console.log(`服务器运行在 http://localhost:${PORT}`);
    });
  }
} else {
  // 使用HTTP启动
  app.listen(PORT, () => {
    console.log(`服务器运行在 http://localhost:${PORT}`);
  });
}