const express = require('express');
const router = express.Router();
const Location = require('../models/location');
const Device = require('../models/device');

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
router.post('/upload', validateLocationData, async (req, res) => {
  try {
    const { deviceId, latitude, longitude, timestamp, accuracy, speed, altitude } = req.body;
    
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
    res.status(201).json({ message: '位置数据上传成功', data: location });
  } catch (error) {
    console.error('位置数据上传失败:', error);
    res.status(500).json({ message: '位置数据上传失败', error: error.message });
  }
});

// 当前位置查询
router.get('/current/:deviceId', async (req, res) => {
  try {
    const { deviceId } = req.params;
    
    if (!deviceId || typeof deviceId !== 'string') {
      return res.status(400).json({ message: '设备ID不能为空且必须为字符串' });
    }
    
    // 查找设备最新位置
    const location = await Location.findOne({ deviceId })
      .sort({ timestamp: -1 })
      .exec();
    
    if (!location) {
      return res.status(404).json({ message: '未找到设备位置数据' });
    }
    
    res.status(200).json({ message: '获取当前位置成功', data: location });
  } catch (error) {
    console.error('获取当前位置失败:', error);
    res.status(500).json({ message: '获取当前位置失败', error: error.message });
  }
});

// 历史轨迹查询
router.get('/history/:deviceId', async (req, res) => {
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
    
    // 构建查询条件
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
    
    res.status(200).json({ message: '获取历史轨迹成功', data: locations });
  } catch (error) {
    console.error('获取历史轨迹失败:', error);
    res.status(500).json({ message: '获取历史轨迹失败', error: error.message });
  }
});

// 设备列表查询
router.get('/devices', async (req, res) => {
  try {
    // 返回数据库中的设备列表
    const devices = await Device.find().exec();
    res.status(200).json({ message: '获取设备列表成功', data: devices });
  } catch (error) {
    console.error('获取设备列表失败:', error);
    res.status(500).json({ message: '获取设备列表失败', error: error.message });
  }
});

module.exports = router;
