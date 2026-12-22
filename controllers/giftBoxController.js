const GiftBox = require('../models/GiftBox');
const Product = require('../models/Product');
const removeUploadedFile = require('../utils/uploadedFile');
const sendControllerError = require('../utils/controllerError');

exports.list = async (req, res) => {
  try { return res.json({ success: true, giftBoxes: await GiftBox.find().sort({ createdAt: -1 }) }); }
  catch (error) { return sendControllerError(res, error); }
};

exports.create = async (req, res) => {
  try {
    const name = String(req.body.name || '').trim();
    const price = Number(req.body.price);
    const cost = Number(req.body.cost || 0);
    if (!name) return res.status(400).json({ success: false, message: 'Gift box name is required.' });
    if (!req.file) return res.status(400).json({ success: false, message: 'Gift box image upload was not received. Please choose the image again.' });
    if (!Number.isFinite(price) || price < 0) return res.status(400).json({ success: false, message: 'Enter a valid non-negative gift box price.' });
    if (!Number.isFinite(cost) || cost < 0) return res.status(400).json({ success: false, message: 'Enter a valid non-negative gift box cost.' });
    const giftBox = await GiftBox.create({ name, price, cost, imageUrl: req.file.publicPath || `/uploads/${req.file.filename}` });
    return res.status(201).json({ success: true, giftBox });
  } catch (error) { return sendControllerError(res, error); }
};

exports.update = async (req, res) => {
  try {
    const giftBox = await GiftBox.findById(req.params.id);
    if (!giftBox) return res.status(404).json({ success: false, message: 'Gift box not found.' });
    const name = String(req.body.name ?? giftBox.name).trim();
    const price = Number(req.body.price ?? giftBox.price);
    const cost = Number(req.body.cost ?? giftBox.cost);
    if (!name || !Number.isFinite(price) || price < 0 || !Number.isFinite(cost) || cost < 0) return res.status(400).json({ success: false, message: 'Enter a name and valid price and cost.' });
    const oldImage = giftBox.imageUrl;
    giftBox.name = name; giftBox.price = price; giftBox.cost = cost;
    if (req.file) giftBox.imageUrl = req.file.publicPath || `/uploads/${req.file.filename}`;
    await giftBox.save();
    if (req.file) await removeUploadedFile(oldImage);
    return res.json({ success: true, giftBox });
  } catch (error) { return sendControllerError(res, error); }
};

exports.remove = async (req, res) => {
  try {
    const giftBox = await GiftBox.findById(req.params.id);
    if (!giftBox) return res.status(404).json({ success: false, message: 'Gift box not found.' });
    await Product.updateMany({ $or: [{ giftBox: giftBox._id }, { 'variants.giftBox': giftBox._id }] }, {
      $unset: { giftBox: 1, 'variants.$[].giftBox': 1 },
    });
    await giftBox.deleteOne();
    await removeUploadedFile(giftBox.imageUrl);
    return res.json({ success: true });
  } catch (error) { return sendControllerError(res, error); }
};
