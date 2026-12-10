const router=require('express').Router(),c=require('../controllers/homepageContentController'),upload=require('../middlewares/upload'),{protect,restrictTo}=require('../middlewares/authMiddleware');
const admin=[protect,restrictTo('Manager','Admin')];
router.get('/',c.publicContent);router.get('/manage',...admin,c.manage);
router.post('/types',...admin,upload.single('image'),upload.persist,c.saveType);router.put('/types/:id',...admin,upload.single('image'),upload.persist,c.saveType);router.delete('/types/:id',...admin,c.deleteType);
router.put('/category-cards/:key',...admin,upload.single('image'),upload.persist,c.saveCategoryCard);
router.put('/landing-image',...admin,upload.single('image'),upload.persist,c.saveLandingImage);
module.exports=router;
