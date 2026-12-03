/*!
 * 条码工坊 · 二维条码编码器
 * PDF417（ISO/IEC 15438）与 DataMatrix ECC200（ISO/IEC 16022）
 * 输出二维模块矩阵：{ cols, rows, bits }
 */
(function (global) {
  'use strict';

  var lib = global.BarcodeLib;
  if (!lib) throw new Error('BarcodeLib 未加载');

  /* ---------------- 通用工具 ---------------- */

  function utf8Bytes(str) {
    var out = [];
    for (var i = 0; i < str.length; i++) {
      var code = str.codePointAt(i);
      if (code > 0xFFFF) i++;
      if (code < 0x80) {
        out.push(code);
      } else if (code < 0x800) {
        out.push(0xC0 | (code >> 6), 0x80 | (code & 63));
      } else if (code < 0x10000) {
        out.push(0xE0 | (code >> 12), 0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
      } else {
        out.push(0xF0 | (code >> 18), 0x80 | ((code >> 12) & 63),
          0x80 | ((code >> 6) & 63), 0x80 | (code & 63));
      }
    }
    return out;
  }

  function isDigitCode(c) { return c >= 48 && c <= 57; }

  /* ================================================================
   * PDF417
   * ================================================================ */

  /* 3 个簇 × 929 个码字的 17 位模式，每项 5 个十六进制字符 */
  var PDF417_HEX = "1d5c01eaf01f57c1d4e01ea781f53e1a8c01d4701a860150401a830150201adc01d6f01eb7c1ace01d6781eb3e158c01ac701586015dc01aef01d77c15ce01ae781d73e15c701ae3c15ef01af7c15e781af3e15f7c1f5fa1d2e01e9781f4be1a4c01d2701e93c1a4601d238148401a4301d21c148201a418148101a6e01d3781e9be14cc01a6701d33c14c601a6381d31e14c301a61c14ee01a7781d3be14e701a73c14e381a71e14f781a7be14f3c14f1e1a2c01d1701e8bc1a2601d1381e89e144401a2301d11c144201a2181441014408146c01a3701d1bc146601a3381d19e146301a31c146181460c147701a3bc147381a39e1471c147bc1a1601d0b81e85e142401a1301d09c142201a1181d08e142101a10c142081a106143601a1b81d0de143301a19c143181a18e1430c143061a1de1438e141401a0b01d05c141201a0981d04e141101a08c141081a08614104141b0141981418c140a01d02e1a04c1a046140821cae01e5781f2be194c01ca701e53c194601ca381e51e128401943012820196e01cb781e5be12cc0196701cb3c12c601963812c3012c1812ee0197781cbbe12e701973c12e3812e1c12f78197be12f3c12fbe1dac01ed701f6bc1da601ed381f69e1b4401da301ed1c1b4201da181ed0e1b4101da0c192c01c9701e4bc1b6c0192601c9381e49e1b6601db381ed9e16c4012420192181c90e16c201b61816c10126c0193701c9bc16ec012660193381c99e16e601b7381db9e16e301261816e1812770193bc16f70127381939e16f381b79e16f1c127bc16fbc1279e16f9e1d9601ecb81f65e1b2401d9301ec9c1b2201d9181ec8e1b2101d90c1b2081b204191601c8b81e45e1b360191301c89c16640122201d99c1c88e16620122101910c166101b30c191061220412360191b81c8de16760123301919c167301b39c1918e167181230c12306123b8191de167b81239c1679c1238e1678e167de1b1401d8b01ec5c1b1201d8981ec4e1b1101d88c1b1081d8861b1041b10212140190b01c85c1634012120190981c84e163201b1981d8ce163101210819086163081b18616304121b0190dc163b012198190ce163981b1ce1638c1218616386163dc163ce1b0a01d8581ec2e1b0901d84c1b0881d8461b0841b082120a0190581c82e161a0120901904c161901b0cc1904616188120841618412082120d8161d8161cc161c61d82c1d8261b0421902c12048160c8160c4160c218ac01c5701e2bc18a601c5381144018a301c51c1142018a181141011408116c018b701c5bc1166018b381c59e1163018b1c116181160c1177018bbc1173818b9e1171c117bc1179e1cd601e6b81f35e19a401cd301e69c19a201cd181e68e19a101cd0c19a081cd06189601c4b81e25e19b60189301c49c13640112201cd9c1c48e1362019b181890c13610112081360811360189b81c4de13760113301cdde1373019b9c1898e137181130c1370c113b8189de137b81139c1379c1138e113de137de1dd401eeb01f75c1dd201ee981f74e1dd101ee8c1dd081ee861dd04199401ccb01e65c1bb40199201eedc1e64e1bb201dd981eece1bb10199081cc861bb081dd861990211140188b01c45c1334011120188981c44e1774013320199981ccce177201bb981ddce188861771013308199861770811102111b0188dc133b011198188ce177b013398199ce177981bbce1118613386111dc133dc111ce177dc133ce1dca01ee581f72e1dc901ee4c1dc881ee461dc841dc82198a01cc581e62e1b9a0198901ee6e1b9901dccc1cc461b988198841b984198821b982110a0188581c42e131a0110901884c173a013190198cc18846173901b9cc1108417388131841108213182110d81886e131d8110cc173d8131cc110c6173cc131c6110ee173ee1dc501ee2c1dc481ee261dc441dc42198501cc2c1b8d0198481cc261b8c81dc661b8c4198421b8c2110501882c130d01104818826171d0130c819866171c81b8e611042171c4130c2171c2130ec171ec171e61ee161dc221cc1619824198221102813068170e811022130621856010a401853010a20185181c28e10a101850c10a081850610b60185b81c2de10b301859c10b181858e10b0c10b0610bb8185de10b9c10b8e10bde18d401c6b01e35c18d201c69818d101c68c18d081c68618d0410940184b01c25c11b40109201c6dc1c24e11b2018d981c6ce11b10109081848611b0818d8610902109b0184dc11bb010998184ce11b9818dce11b8c10986109dc11bdc109ce11bce1cea01e7581f3ae1ce901e74c1ce881e7461ce841ce8218ca01c65819da018c901c64c19d901cecc1c64619d8818c8419d8418c8219d82108a018458119a0108901c66e13ba01199018ccc1844613b9019dcc1088413b88119841088211982108d81846e119d8108cc13bd8119cc108c613bcc119c6108ee119ee13bee1ef501f7ac1ef481f7a61ef441ef421ce501e72c1ded01ef6c1e7261dec81ef661dec41ce421dec218c501c62c19cd018c481c6261bdd019cc81ce661bdc81dee618c421bdc419cc21bdc2108501842c118d01084818426139d0118c818c6617bd0139c819ce61084217bc81bde6118c217bc41086c118ec10866139ec118e617bec139e617be61ef281f7961ef241ef221ce281e7161de681ef361de641ce221de6218c281c61619c6818c241bce819c6418c221bce419c621bce210828184161186818c36138e81186410822179e8138e411862179e4138e2179e211876179f61ef121de341de3219c341bc741bc721183413874178f4178f2105401052018298105101050810504105b0105981058c10586105dc105ce186a0186901c34c186881c3461868418682104a01825810da0186d81824c10d90186cc10d88186c610d841048210d82104d81826e10dd8186ee10dcc104c610dc6104ee10dee1c7501c7481c7441c7421865018ed01c76c1c32618ec81c76618ec41864218ec21045010cd0104481822611dd010cc81044411dc810cc41044211dc410cc21046c10cec1046611dec10ce611de61e7a81e7a41e7a21c7281cf681e7b61cf641c7221cf62186281c31618e681c73619ee818e641862219ee418e6219ee2104281821610c681863611ce810c641042213de811ce410c6213de411ce21043610c7611cf613df61f7d41f7d21e7941efb41e7921efb21c7141cf341c7121df741cf321df721861418e341861219e7418e321bef41f5601fab81ea401f5301fa9c1ea201f5181fa8e1ea101f50c1ea081f5061ea041eb601f5b81fade1d6401eb301f59c1d6201eb181f58e1d6101eb0c1d6081eb061d6041d7601ebb81f5de1ae401d7301eb9c1ae201d7181eb8e1ae101d70c1ae081d7061ae041af601d7b81ebde15e401af301d79c15e201af181d78e15e101af0c15e081af0615f601afb81d7de15f301af9c15f181af8e15f0c15fb81afde15f9c15f8e1e9401f4b01fa5c1e9201f4981fa4e1e9101f48c1e9081f4861e9041e9021d3401e9b01f4dc1d3201e9981f4ce1d3101e98c1d3081e9861d3041d3021a7401d3b01e9dc1a7201d3981e9ce1a7101d38c1a7081d3861a7041a70214f401a7b01d3dc14f201a7981d3ce14f101a78c14f081a78614f0414fb01a7dc14f981a7ce14f8c14f8614fdc14fce1e8a01f4581fa2e1e8901f44c1e8881f4461e8841e8821d1a01e8d81f46e1d1901e8cc1d1881e8c61d1841d1821a3a01d1d81e8ee1a3901d1cc1a3881d1c61a3841a382147a01a3d81d1ee147901a3cc147881a3c61478414782147d81a3ee147cc147c6147ee1e8501f42c1e8481f4261e8441e8421d0d01e86c1d0c81e8661d0c41d0c21a1d01d0ec1a1c81d0e61a1c41a1c2143d01a1ec143c81a1e6143c4143c2143ec143e61e8281f4161e8241e8221d0681e8361d0641d0621a0e81d0761a0e41a0e2141e81a0f6141e4141e21e8141e8121d0341d0321a0741a0721e5401f2b01f95c1e5201f2981f94e1e5101f28c1e5081f2861e5041e5021cb401e5b01f2dc1cb201e5981f2ce1cb101e58c1cb081e5861cb041cb02197401cbb01e5dc197201cb981e5ce197101cb8c197081cb86197041970212f40197b01cbdc12f20197981cbce12f101978c12f081978612f0412fb0197dc12f98197ce12f8c12f8612fdc12fce1f6a01fb5816bf01f6901fb4c169f81f6881fb46168fc1f6841f6821e4a01f2581f92e1eda01e4901fb6e1ed901f6cc1f2461ed881e4841ed841e4821ed821c9a01e4d81f26e1dba01c9901e4cc1db901edcc1e4c61db881c9841db841c9821db82193a01c9d81e4ee1b7a0193901c9cc1b7901dbcc1c9c61b788193841b784193821b782127a0193d81c9ee16fa012790193cc16f901b7cc193c616f881278416f8412782127d8193ee16fd8127cc16fcc127c616fc6127ee1f6501fb2c165f81f6481fb26164fc1f6441647e1f6421e4501f22c1ecd01e4481f2261ecc81f6661ecc41e4421ecc21c8d01e46c1d9d01c8c81e4661d9c81ece61d9c41c8c21d9c2191d01c8ec1b3d0191c81c8e61b3c81d9e61b3c4191c21b3c2123d0191ec167d0123c8191e6167c81b3e6167c4123c2167c2123ec167ec123e6167e61f6281fb16162fc1f6241627e1f6221e4281f2161ec681f6361ec641e4221ec621c8681e4361d8e81c8641d8e41c8621d8e2190e81c8761b1e81d8f61b1e4190e21b1e2121e8190f6163e8121e4163e4121e2163e2121f6163f61f6141617e1f6121e4141ec341e4121ec321c8341d8741c8321d872190741b0f4190721b0f2120f4161f4120f2161f21f60a1e40a1ec1a1c81a1d83a1903a1b07a1e2a01f1581f8ae1e2901f14c1e2881f1461e2841e2821c5a01e2d81f16e1c5901e2cc1c5881e2c61c5841c58218ba01c5d81e2ee18b901c5cc18b881c5c618b8418b82117a018bd81c5ee1179018bcc1178818bc61178411782117d818bee117cc117c6117ee1f3501f9ac135f81f3481f9a6134fc1f3441347e1f3421e2501f12c1e6d01e2481f1261e6c81f3661e6c41e2421e6c21c4d01e26c1cdd01c4c81e2661cdc81e6e61cdc41c4c21cdc2189d01c4ec19bd0189c81c4e619bc81cde619bc4189c219bc2113d0189ec137d0113c8189e6137c819be6137c4113c2137c2113ec137ec113e6137e61fba8175f01bafc1fba4174f81ba7e1fba21747c1743e1f3281f996132fc1f7681fbb6176fc1327e1f7641f3221767e1f7621e2281f1161e6681e2241eee81f7761e2221eee41e6621eee21c4681e2361cce81c4641dde81cce41c4621dde41cce21dde2188e81c476199e8188e41bbe8199e4188e21bbe4199e21bbe2111e8188f6133e8111e4177e8133e4111e2177e4133e2177e2111f6133f61fb94172f81b97e1fb921727c1723e1f3141317e1f7341f3121737e1f7321e2141e6341e2121ee741e6321ee721c4341cc741c4321dcf41cc721dcf218874198f4188721b9f4198f21b9f2110f4131f4110f2173f4131f2173f21fb8a1717c1713e1f30a1f71a1e20a1e61a1ee3a1c41a1cc3a1dc7a1883a1987a1b8fa1107a130fa171fa170be1e1501f0ac1e1481f0a61e1441e1421c2d01e16c1c2c81e1661c2c41c2c2185d01c2ec185c81c2e6185c4185c210bd0185ec10bc8185e610bc410bc210bec10be61f1a81f8d611afc1f1a411a7e1f1a21e1281f0961e3681e1241e3641e1221e3621c2681e1361c6e81c2641c6e41c2621c6e2184e81c27618de8184e418de4184e218de2109e8184f611be8109e411be4109e211be2109f611bf61f9d413af819d7e1f9d213a7c13a3e1f1941197e1f3b41f19213b7e1f3b21e1141e3341e1121e7741e3321e7721c2341c6741c2321cef41c6721cef21847418cf41847219df418cf219df2108f4119f4108f213bf4119f213bf217af01bd7c17a781bd3e17a3c17a1e1f9ca1397c1fbda17b7c1393e17b3e1f18a1f39a1f7ba1e10a1e31a1e73a1ef7a1c21a1c63a1ce7a1defa1843a18c7a19cfa1bdfa1087a118fa139fa179781bcbe1793c1791e138be179be178bc1789e1785e1e0a81e0a41e0a21c1681e0b61c1641c162182e81c176182e4182e2105e8182f6105e4105e2105f61f0d410d7e1f0d21e0941e1b41e0921e1b21c1341c3741c1321c37218274186f418272186f2104f410df4104f210df21f8ea11d7c11d3e1f0ca1f1da1e08a1e19a1e3ba1c11a1c33a1c77a1823a1867a18efa1047a10cfa11dfa13d7819ebe13d3c13d1e11cbe13dbe17d701bebc17d381be9e17d1c17d0e13cbc17dbc13c9e17d9e17cb81be5e17c9c17c8e13c5e17cde17c5c17c4e17c2e1c0b41c0b21817418172102f4102f21e0da1c09a1c1ba1813a1837a1027a106fa10ebe11ebc11e9e13eb819f5e13e9c13e8e11e5e13ede17eb01bf5c17e981bf4e17e8c17e8613e5c17edc13e4e17ece17e581bf2e17e4c17e4613e2e17e6e17e2c17e2610f5e11f5c11f4e13f5819fae13f4c13f4611f2e13f6e13f2c13f261abe01d5f8153c01a9f01d4fc151e01a8f81d47e150f01a87c150781fad015be01adf81fac8159f01acfc1fac4158f81ac7e1fac21587c1f5d01faec15df81f5c81fae615cfc1f5c415c7e1f5c21ebd01f5ec1ebc81f5e61ebc41ebc21d7d01ebec1d7c81ebe61d7c41d7c21afd01d7ec1afc81d7e61afc414bc01a5f01d2fc149e01a4f81d27e148f01a47c148781a43e1483c1fa6814df01a6fc1fa6414cf81a67e1fa6214c7c14c3e1f4e81fa7614efc1f4e414e7e1f4e21e9e81f4f61e9e41e9e21d3e81e9f61d3e41d3e21a7e81d3f61a7e41a7e2145e01a2f81d17e144f01a27c144781a23e1443c1441e1fa34146f81a37e1fa321467c1463e1f4741477e1f4721e8f41e8f21d1f41d1f21a3f41a3f2142f01a17c142781a13e1423c1421e1fa1a1437c1433e1f43a1e87a1d0fa141781a0be1413c1411e141be140bc1409e12bc0195f01cafc129e0194f81ca7e128f01947c128781943e1283c1f96812df0196fc1f96412cf81967e1f96212c7c12c3e1f2e81f97612efc1f2e412e7e1f2e21e5e81f2f61e5e41e5e21cbe81e5f61cbe41cbe2197e81cbf6197e4197e21b5e01daf81ed7e169c01b4f01da7c168e01b4781da3e168701b43c168381b41e1681c125e0192f81c97e16de0124f01927c16cf01b67c1923e16c781243c16c3c1241e16c1e1f934126f81937e1fb741f93216ef81267c1fb7216e7c1263e16e3e1f2741277e1f6f41f27216f7e1f6f21e4f41edf41e4f21edf21c9f41dbf41c9f21dbf2193f4193f2165c01b2f01d97c164e01b2781d93e164701b23c164381b21e1641c1640e122f01917c166f0122781913e166781b33e1663c1221e1661e1f91a1237c1fb3a1677c1233e1673e1f23a1f67a1e47a1ecfa1c8fa1d9fa191fa162e01b1781d8be162701b13c162381b11e1621c1620e12178190be163781213c1633c1211e1631e121be163be161701b0bc161381b09e1611c1610e120bc161bc1209e1619e160b81b05e1609c1608e1205e160de1605c1604e115e018af81c57e114f018a7c1147818a3e1143c1141e1f8b4116f818b7e1f8b21167c1163e1f1741177e1f1721e2f41e2f21c5f41c5f218bf418bf2135c019af01cd7c134e019a781cd3e1347019a3c1343819a1e1341c1340e112f01897c136f0112781893e1367819b3e1363c1121e1361e1f89a1137c1f9ba1377c1133e1373e1f13a1f37a1e27a1e6fa1c4fa1cdfa189fa1bae01dd781eebe174c01ba701dd3c174601ba381dd1e174301ba1c174181ba0e1740c132e0199781ccbe176e0132701993c176701bb3c1991e176381321c1761c1320e1760e11178188be133781113c177781333c1111e1773c1331e1771e111be133be177be172c01b9701dcbc172601b9381dc9e172301b91c172181b90e1720c1720613170198bc17370131381989e173381b99e1731c1310e1730e110bc131bc1109e173bc1319e1739e171601b8b81dc5e171301b89c171181b88e1710c17106130b81985e171b81309c1719c1308e1718e1105e130de171de170b01b85c170981b84e1708c170861305c170dc1304e170ce170581b82e1704c170461302e1706e1702c1702610af01857c10a781853e10a3c10a1e10b7c10b3e1f0ba1e17a1c2fa185fa11ae018d781c6be11a7018d3c11a3818d1e11a1c11a0e10978184be11b781093c11b3c1091e11b1e109be11bbe13ac019d701cebc13a6019d381ce9e13a3019d1c13a1819d0e13a0c13a061197018cbc13b701193818c9e13b381191c13b1c1190e13b0e108bc119bc1089e13bbc1199e13b9e1bd601deb81ef5e17a401bd301de9c17a201bd181de8e17a101bd0c17a081bd0617a041396019cb81ce5e17b601393019c9c17b301bd9c19c8e17b181390c17b0c1390617b06118b818c5e139b81189c17bb81399c1188e17b9c1398e17b8e1085e118de139de17bde179401bcb01de5c179201bc981de4e179101bc8c179081bc861790417902138b019c5c179b01389819c4e179981bcce1798c13886179861185c138dc1184e179dc138ce179ce178a01bc581de2e178901bc4c178881bc4617884178821385819c2e178d81384c178cc13846178c61182e1386e178ee178501bc2c178481bc2617844178421382c1786c1382617866178281bc161782417822138161783610578182be1053c1051e105be10d70186bc10d381869e10d1c10d0e104bc10dbc1049e10d9e11d6018eb81c75e11d3018e9c11d1818e8e11d0c11d0610cb81865e11db810c9c11d9c10c8e11d8e1045e10cde11dde13d4019eb01cf5c13d2019e981cf4e13d1019e8c13d0819e8613d0413d0211cb018e5c13db011c9818e4e13d9819ece13d8c11c8613d8610c5c11cdc10c4e13ddc11cce13dce1bea01df581efae1be901df4c1be881df461be841be8213ca019e581cf2e17da013c9019e4c17d901becc19e4617d8813c8417d8413c8217d8211c5818e2e13cd811c4c17dd813ccc11c4617dcc13cc617dc610c2e11c6e13cee17dee1be501df2c1be481df261be441be4213c5019e2c17cd013c4819e2617cc81be6617cc413c4217cc211c2c13c6c11c2617cec13c6617ce61be281df161be241be2213c2819e1617c6813c2417c6413c2217c6211c1613c3617c761be141be1213c1417c3413c1217c32102bc1029e106b81835e1069c1068e1025e106de10eb01875c10e981874e10e8c10e861065c10edc1064e10ece11ea018f581c7ae11e9018f4c11e8818f4611e8411e8210e581872e11ed818f6e11ecc10e4611ec61062e10e6e11eee19f501cfac19f481cfa619f4419f4211e5018f2c13ed019f6c18f2613ec811e4413ec411e4213ec210e2c11e6c10e2613eec11e6613ee61dfa81efd61dfa41dfa219f281cf961bf6819f241bf6419f221bf6211e2818f1613e6811e2417ee813e6411e2217ee413e6217ee210e1611e3613e7617ef61df941df9219f141bf3419f121bf3211e1413e3411e1217e7413e3217e721df8a19f0a1bf1a11e0a13e1a17e3a1035c1034e10758183ae1074c107461032e1076e10f50187ac10f48187a610f4410f421072c10f6c1072610f6618fa81c7d618fa418fa210f281879611f6818fb611f6410f2211f621071610f3611f761cfd41cfd218f9419fb418f9219fb210f1411f3410f1213f7411f3213f721cfca18f8a19f9a10f0a11f1a13f3a103ac103a6107a8183d6107a4107a210396107b6187d4187d21079410fb41079210fb21c7ea";

  var pdf417Table = null;
  function pdf417Pattern(cluster, value) {
    if (!pdf417Table) {
      pdf417Table = [[], [], []];
      for (var c = 0; c < 3; c++) {
        for (var i = 0; i < 929; i++) {
          pdf417Table[c][i] = parseInt(PDF417_HEX.substr((c * 929 + i) * 5, 5), 16);
        }
      }
    }
    return pdf417Table[cluster][value];
  }

  function patternBits(pattern, len) {
    var s = '';
    for (var i = len - 1; i >= 0; i--) s += ((pattern >> i) & 1) ? '1' : '0';
    return s;
  }

  /* 文本压缩的子模式表（ISO/IEC 15438 附件） */
  var MIXED_RAW = [48, 49, 50, 51, 52, 53, 54, 55, 56, 57, 38, 13, 9, 44, 58,
    35, 45, 46, 36, 47, 43, 37, 42, 61, 94, 0, 32, 0, 0, 0];
  var PUNCT_RAW = [59, 60, 62, 64, 91, 92, 93, 95, 96, 126, 33, 13, 9, 44, 58,
    10, 45, 46, 36, 47, 34, 124, 42, 40, 41, 63, 123, 125, 39, 0];

  var MIXED = new Array(128);
  var PUNCT = new Array(128);
  (function () {
    var i;
    for (i = 0; i < 128; i++) { MIXED[i] = -1; PUNCT[i] = -1; }
    for (i = 0; i < MIXED_RAW.length; i++) if (MIXED_RAW[i] !== 0) MIXED[MIXED_RAW[i]] = i;
    for (i = 0; i < PUNCT_RAW.length; i++) if (PUNCT_RAW[i] !== 0) PUNCT[PUNCT_RAW[i]] = i;
  })();

  function isAlphaUpper(c) { return c === 32 || (c >= 65 && c <= 90); }
  function isAlphaLower(c) { return c === 32 || (c >= 97 && c <= 122); }
  function isMixedChar(c) { return c < 128 && MIXED[c] !== -1; }
  function isPunctChar(c) { return c < 128 && PUNCT[c] !== -1; }
  function isTextChar(c) { return c === 9 || c === 10 || c === 13 || (c >= 32 && c <= 126); }

  /* 子模式：0 Alpha / 1 Lower / 2 Mixed / 3 Punctuation */
  function pdf417TextCodes(text, submode) {
    var tmp = [];
    var idx = 0;
    while (idx < text.length) {
      var ch = text.charCodeAt(idx);
      if (submode === 0) {
        if (isAlphaUpper(ch)) {
          tmp.push(ch === 32 ? 26 : ch - 65);
        } else if (isAlphaLower(ch)) {
          submode = 1; tmp.push(27); continue;
        } else if (isMixedChar(ch)) {
          submode = 2; tmp.push(28); continue;
        } else {
          tmp.push(29); tmp.push(PUNCT[ch]);
        }
      } else if (submode === 1) {
        if (isAlphaLower(ch)) {
          tmp.push(ch === 32 ? 26 : ch - 97);
        } else if (isAlphaUpper(ch)) {
          tmp.push(27); tmp.push(ch - 65);
        } else if (isMixedChar(ch)) {
          submode = 2; tmp.push(28); continue;
        } else {
          tmp.push(29); tmp.push(PUNCT[ch]);
        }
      } else if (submode === 2) {
        if (isMixedChar(ch)) {
          tmp.push(MIXED[ch]);
        } else if (isAlphaUpper(ch)) {
          submode = 0; tmp.push(28); continue;
        } else if (isAlphaLower(ch)) {
          submode = 1; tmp.push(27); continue;
        } else {
          if (idx + 1 < text.length && isPunctChar(text.charCodeAt(idx + 1))) {
            submode = 3; tmp.push(25); continue;
          }
          tmp.push(29); tmp.push(PUNCT[ch]);
        }
      } else {
        if (isPunctChar(ch)) {
          tmp.push(PUNCT[ch]);
        } else {
          submode = 0; tmp.push(29); continue;
        }
      }
      idx++;
    }

    var out = [];
    for (var i = 0; i < tmp.length; i += 2) {
      out.push(i + 1 < tmp.length ? tmp[i] * 30 + tmp[i + 1] : tmp[i] * 30 + 29);
    }
    return { codes: out, submode: submode };
  }

  /** 每 44 位数字转成若干 base-900 码字（前面补 1 防止前导零） */
  function pdf417NumericCodes(digits, out) {
    for (var start = 0; start < digits.length; start += 44) {
      var part = '1' + digits.substr(start, 44);
      var base = [0];
      for (var i = 0; i < part.length; i++) {
        var carry = part.charCodeAt(i) - 48;
        for (var k = base.length - 1; k >= 0; k--) {
          var v = base[k] * 10 + carry;
          base[k] = v % 900;
          carry = Math.floor(v / 900);
        }
        while (carry > 0) {
          base.unshift(carry % 900);
          carry = Math.floor(carry / 900);
        }
      }
      for (i = 0; i < base.length; i++) out.push(base[i]);
    }
  }

  function pdf417ByteCodes(bytes, out, startMode) {
    if (bytes.length === 1 && startMode === 'TEXT') {
      out.push(913); // 单字节用 Shift
    } else {
      out.push(bytes.length % 6 === 0 ? 924 : 901);
    }
    var i = 0;
    for (; bytes.length - i >= 6; i += 6) {
      var t = 0;
      for (var j = 0; j < 6; j++) t = t * 256 + bytes[i + j];
      var cw = [];
      for (j = 0; j < 5; j++) { cw.push(t % 900); t = Math.floor(t / 900); }
      for (j = 4; j >= 0; j--) out.push(cw[j]);
    }
    for (; i < bytes.length; i++) out.push(bytes[i]);
  }

  function pdf417CountDigits(text, start) {
    var n = 0;
    while (start + n < text.length && isDigitCode(text.charCodeAt(start + n))) n++;
    return n;
  }

  function pdf417CountText(text, start) {
    var i = start;
    while (i < text.length) {
      var n = 0;
      while (n < 13 && i < text.length && isDigitCode(text.charCodeAt(i))) { n++; i++; }
      if (n >= 13) return i - start - n;
      if (n > 0) continue;
      if (!isTextChar(text.charCodeAt(i))) break;
      i++;
    }
    return i - start;
  }

  function pdf417CountBytes(text, start) {
    var i = start;
    while (i < text.length) {
      var c = text.charCodeAt(i);
      if (isTextChar(c)) break;
      if (isDigitCode(c) && pdf417CountDigits(text, i) >= 13) break;
      i++;
    }
    return i - start;
  }

  function pdf417HighLevel(text) {
    var out = [];
    var mode = 'TEXT';
    var submode = 0;
    var i = 0;
    while (i < text.length) {
      var digits = pdf417CountDigits(text, i);
      if (digits >= 13) {
        if (mode !== 'NUMERIC') { out.push(902); mode = 'NUMERIC'; }
        pdf417NumericCodes(text.substr(i, digits), out);
        i += digits;
        continue;
      }
      var t = pdf417CountText(text, i);
      if (t > 0) {
        if (mode !== 'TEXT') { out.push(900); mode = 'TEXT'; submode = 0; }
        var r = pdf417TextCodes(text.substr(i, t), submode);
        for (var k = 0; k < r.codes.length; k++) out.push(r.codes[k]);
        submode = r.submode;
        i += t;
        continue;
      }
      var b = pdf417CountBytes(text, i) || 1;
      pdf417ByteCodes(utf8Bytes(text.substr(i, b)), out, mode);
      mode = 'BYTE';
      i += b;
    }
    return out;
  }

  /* GF(929) 上的 RS 纠错码 */
  function pdf417EC(data, level) {
    var k = 1 << (level + 1);
    var gen = [1];
    var alpha = 1;
    for (var i = 1; i <= k; i++) {
      alpha = (alpha * 3) % 929;
      var next = [];
      for (var j = 0; j <= gen.length; j++) next.push(0);
      for (j = 0; j < gen.length; j++) {
        next[j] = (next[j] + gen[j] * (929 - alpha)) % 929;
        next[j + 1] = (next[j + 1] + gen[j]) % 929;
      }
      gen = next;
    }

    var e = [];
    for (i = 0; i < k; i++) e.push(0);
    for (i = 0; i < data.length; i++) {
      var t1 = (data[i] + e[k - 1]) % 929;
      for (var m = k - 1; m >= 1; m--) {
        e[m] = (e[m - 1] + 929 - (t1 * gen[m]) % 929) % 929;
      }
      e[0] = (929 - (t1 * gen[0]) % 929) % 929;
    }
    var out = [];
    for (m = k - 1; m >= 0; m--) out.push(e[m] === 0 ? 0 : 929 - e[m]);
    return out;
  }

  function pdf417Rows(m, k, c) {
    var r = Math.floor((m + 1 + k) / c) + 1;
    if (c * r >= m + 1 + k + c) r--;
    return r;
  }

  function pdf417Dimensions(m, k) {
    var best = null;
    var bestDiff = Infinity;
    var lastCols = 2;
    for (var cols = 2; cols <= 30; cols++) {
      lastCols = cols;
      var rows = pdf417Rows(m, k, cols);
      if (rows < 3) break;
      if (rows > 30) continue;
      var ratio = ((17 * cols + 69) * 0.357) / (rows * 2.0);
      var diff = Math.abs(ratio - 3.0);
      if (best && diff > bestDiff) continue;
      bestDiff = diff;
      best = [cols, rows];
    }
    if (best) return best;
    var fallbackRows = pdf417Rows(m, k, lastCols);
    if (fallbackRows <= 90) return [lastCols, fallbackRows];
    throw new Error('数据过长，PDF417 无法容纳');
  }

  function pdf417Encode(text, opts) {
    if (!text.length) throw new Error('请输入条码数据');
    var level = opts && opts.pdfEc != null ? opts.pdfEc : 2;
    if (level < 0 || level > 8) level = 2;

    var codewords = pdf417HighLevel(text);
    var k = 1 << (level + 1);
    if (codewords.length + k + 1 > 929) throw new Error('数据过长，PDF417 最多约 900 个码字');

    var dim = pdf417Dimensions(codewords.length, k);
    var cols = dim[0];
    var rows = dim[1];
    var pad = Math.max(0, cols * rows - k - codewords.length - 1);

    var data = [codewords.length + pad + 1];
    for (var i = 0; i < codewords.length; i++) data.push(codewords[i]);
    for (i = 0; i < pad; i++) data.push(900);

    var ec = pdf417EC(data, level);
    var all = data.concat(ec);
    if (all.length !== cols * rows) throw new Error('PDF417 内部尺寸不一致');

    var START = 0x1fea8;
    var STOP = 0x3fa29;
    var rowBits = [];
    var idx = 0;
    for (var y = 0; y < rows; y++) {
      var cluster = y % 3;
      var left;
      var right;
      if (cluster === 0) {
        left = 30 * Math.floor(y / 3) + Math.floor((rows - 1) / 3);
        right = 30 * Math.floor(y / 3) + (cols - 1);
      } else if (cluster === 1) {
        left = 30 * Math.floor(y / 3) + level * 3 + ((rows - 1) % 3);
        right = 30 * Math.floor(y / 3) + Math.floor((rows - 1) / 3);
      } else {
        left = 30 * Math.floor(y / 3) + (cols - 1);
        right = 30 * Math.floor(y / 3) + level * 3 + ((rows - 1) % 3);
      }

      var bits = patternBits(START, 17);
      bits += patternBits(pdf417Pattern(cluster, left), 17);
      for (var x = 0; x < cols; x++) {
        bits += patternBits(pdf417Pattern(cluster, all[idx++]), 17);
      }
      bits += patternBits(pdf417Pattern(cluster, right), 17);
      bits += patternBits(STOP, 18);
      rowBits.push(bits);
    }

    var rowHeight = 3;
    var matrixBits = '';
    for (y = 0; y < rows; y++) {
      for (var r = 0; r < rowHeight; r++) matrixBits += rowBits[y];
    }

    return {
      matrix: { cols: 17 * cols + 69, rows: rows * rowHeight, bits: matrixBits },
      text: text,
      note: '容错等级 L' + level + ' · ' + cols + ' 列 × ' + rows + ' 行'
    };
  }

  /* ================================================================
   * DataMatrix ECC200
   * ================================================================ */

  /* [数据码字, 纠错码字, 区域宽, 区域高, 区域数, 每块数据, 每块纠错] */
  var DM_SYMBOLS = [
    [3, 5, 8, 8, 1],
    [5, 7, 10, 10, 1],
    [8, 10, 12, 12, 1],
    [12, 12, 14, 14, 1],
    [18, 14, 16, 16, 1],
    [22, 18, 18, 18, 1],
    [30, 20, 20, 20, 1],
    [36, 24, 22, 22, 1],
    [44, 28, 24, 24, 1],
    [62, 36, 14, 14, 4],
    [86, 42, 16, 16, 4],
    [114, 48, 18, 18, 4],
    [144, 56, 20, 20, 4],
    [174, 68, 22, 22, 4],
    [204, 84, 24, 24, 4, 102, 42],
    [280, 112, 14, 14, 16, 140, 56],
    [368, 144, 16, 16, 16, 92, 36],
    [456, 192, 18, 18, 16, 114, 48],
    [576, 224, 20, 20, 16, 144, 56],
    [696, 272, 22, 22, 16, 174, 68],
    [816, 336, 24, 24, 16, 136, 56],
    [1050, 408, 18, 18, 36, 175, 68],
    [1304, 496, 20, 20, 36, 163, 62]
  ];

  function dmSymbolFor(need) {
    for (var i = 0; i < DM_SYMBOLS.length; i++) {
      var s = DM_SYMBOLS[i];
      if (need <= s[0]) {
        return {
          data: s[0], ec: s[1], mw: s[2], mh: s[3], regions: s[4],
          rsBlockData: s[5] || s[0], rsBlockError: s[6] || s[1]
        };
      }
    }
    throw new Error('数据过长，DataMatrix 最多 1304 个码字');
  }

  function dmTokens(text, gs1) {
    var tokens = [];
    function pushChars(str) {
      for (var i = 0; i < str.length;) {
        var cp = str.codePointAt(i);
        tokens.push({ ch: cp });
        i += cp > 0xFFFF ? 2 : 1;
      }
    }
    if (!gs1) {
      pushChars(text);
      return tokens;
    }
    var re = /\((\d{2,4})\)/g;
    var last = 0;
    var m;
    var found = false;
    while ((m = re.exec(text)) !== null) {
      found = true;
      pushChars(text.slice(last, m.index));
      tokens.push({ fnc1: true });
      pushChars(m[1]);
      last = re.lastIndex;
    }
    pushChars(text.slice(last));
    if (!found) tokens.unshift({ fnc1: true });
    return tokens;
  }

  function dmAsciiCodewords(tokens) {
    var cws = [];
    var i = 0;
    while (i < tokens.length) {
      var t = tokens[i];
      if (t.fnc1) { cws.push(232); i++; continue; }
      if (t.ch >= 48 && t.ch <= 57 && i + 1 < tokens.length && !tokens[i + 1].fnc1 &&
          tokens[i + 1].ch >= 48 && tokens[i + 1].ch <= 57) {
        cws.push(10 * (t.ch - 48) + (tokens[i + 1].ch - 48) + 130);
        i += 2;
        continue;
      }
      if (t.ch < 128) { cws.push(t.ch + 1); i++; continue; }
      var bytes = utf8Bytes(String.fromCodePoint(t.ch));
      for (var b = 0; b < bytes.length; b++) {
        if (bytes[b] < 128) cws.push(bytes[b] + 1);
        else { cws.push(235); cws.push(bytes[b] - 128 + 1); }
      }
      i++;
    }
    return cws;
  }

  /* GF(256)，本原多项式 0x12D */
  var GF_LOG = new Array(256);
  var GF_ALOG = new Array(255);
  (function () {
    var p = 1;
    for (var i = 0; i < 255; i++) {
      GF_ALOG[i] = p;
      GF_LOG[p] = i;
      p <<= 1;
      if (p & 0x100) p ^= 0x12D;
    }
  })();

  function dmGenerator(k) {
    var gen = [1];
    for (var i = 1; i <= k; i++) {
      var a = GF_ALOG[i % 255];
      var next = [];
      for (var j = 0; j <= gen.length; j++) next.push(0);
      for (j = 0; j < gen.length; j++) {
        if (gen[j] !== 0) next[j] ^= GF_ALOG[(GF_LOG[gen[j]] + GF_LOG[a]) % 255];
        next[j + 1] ^= gen[j];
      }
      gen = next;
    }
    return gen.slice(0, k);
  }

  function dmECCBlock(data, k) {
    var poly = dmGenerator(k);
    var ecc = [];
    for (var i = 0; i < k; i++) ecc.push(0);
    for (i = 0; i < data.length; i++) {
      var m = ecc[k - 1] ^ data[i];
      for (var j = k - 1; j > 0; j--) {
        ecc[j] = (m !== 0 && poly[j] !== 0)
          ? ecc[j - 1] ^ GF_ALOG[(GF_LOG[m] + GF_LOG[poly[j]]) % 255]
          : ecc[j - 1];
      }
      ecc[0] = (m !== 0 && poly[0] !== 0)
        ? GF_ALOG[(GF_LOG[m] + GF_LOG[poly[0]]) % 255]
        : 0;
    }
    return ecc.reverse();
  }

  function dmAddECC(data, sym) {
    var blockCount = sym.data / sym.rsBlockData;
    var out = data.slice();
    if (blockCount === 1) {
      return out.concat(dmECCBlock(data, sym.ec));
    }
    var ecArr = [];
    for (var i = 0; i < sym.ec; i++) ecArr.push(0);
    for (var block = 0; block < blockCount; block++) {
      var blockData = [];
      for (var d = block; d < sym.data; d += blockCount) blockData.push(data[d]);
      var ecc = dmECCBlock(blockData, sym.rsBlockError);
      var pos = 0;
      for (var e = block; e < sym.rsBlockError * blockCount; e += blockCount) {
        ecArr[e] = ecc[pos++];
      }
    }
    return out.concat(ecArr);
  }

  /** ECC200 的 utah 排布 */
  function dmPlace(codewords, numcols, numrows) {
    var bits = [];
    for (var i = 0; i < numcols * numrows; i++) bits.push(-1);

    function module(row, col, pos, bit) {
      if (row < 0) { row += numrows; col += 4 - ((numrows + 4) % 8); }
      if (col < 0) { col += numcols; row += 4 - ((numcols + 4) % 8); }
      bits[row * numcols + col] = (codewords[pos] & (1 << (8 - bit))) ? 1 : 0;
    }
    function utah(row, col, pos) {
      module(row - 2, col - 2, pos, 1);
      module(row - 2, col - 1, pos, 2);
      module(row - 1, col - 2, pos, 3);
      module(row - 1, col - 1, pos, 4);
      module(row - 1, col, pos, 5);
      module(row, col - 2, pos, 6);
      module(row, col - 1, pos, 7);
      module(row, col, pos, 8);
    }
    function corner1(pos) {
      module(numrows - 1, 0, pos, 1);
      module(numrows - 1, 1, pos, 2);
      module(numrows - 1, 2, pos, 3);
      module(0, numcols - 2, pos, 4);
      module(0, numcols - 1, pos, 5);
      module(1, numcols - 1, pos, 6);
      module(2, numcols - 1, pos, 7);
      module(3, numcols - 1, pos, 8);
    }
    function corner2(pos) {
      module(numrows - 3, 0, pos, 1);
      module(numrows - 2, 0, pos, 2);
      module(numrows - 1, 0, pos, 3);
      module(0, numcols - 4, pos, 4);
      module(0, numcols - 3, pos, 5);
      module(0, numcols - 2, pos, 6);
      module(0, numcols - 1, pos, 7);
      module(1, numcols - 1, pos, 8);
    }
    function corner3(pos) {
      module(numrows - 3, 0, pos, 1);
      module(numrows - 2, 0, pos, 2);
      module(numrows - 1, 0, pos, 3);
      module(0, numcols - 2, pos, 4);
      module(0, numcols - 1, pos, 5);
      module(1, numcols - 1, pos, 6);
      module(2, numcols - 1, pos, 7);
      module(3, numcols - 1, pos, 8);
    }
    function corner4(pos) {
      module(numrows - 1, 0, pos, 1);
      module(numrows - 1, numcols - 1, pos, 2);
      module(0, numcols - 3, pos, 3);
      module(0, numcols - 2, pos, 4);
      module(0, numcols - 1, pos, 5);
      module(1, numcols - 3, pos, 6);
      module(1, numcols - 2, pos, 7);
      module(1, numcols - 1, pos, 8);
    }

    var pos = 0;
    var row = 4;
    var col = 0;
    do {
      if (row === numrows && col === 0) corner1(pos++);
      if (row === numrows - 2 && col === 0 && (numcols % 4) !== 0) corner2(pos++);
      if (row === numrows - 2 && col === 0 && (numcols % 8) === 4) corner3(pos++);
      if (row === numrows + 4 && col === 2 && (numcols % 8) === 0) corner4(pos++);

      do {
        if (row < numrows && col >= 0 && bits[row * numcols + col] < 0) utah(row, col, pos++);
        row -= 2;
        col += 2;
      } while (row >= 0 && col < numcols);
      row++;
      col += 3;

      do {
        if (row >= 0 && col < numcols && bits[row * numcols + col] < 0) utah(row, col, pos++);
        row += 2;
        col -= 2;
      } while (row < numrows && col >= 0);
      row += 3;
      col++;
    } while (row < numrows || col < numcols);

    if (bits[(numrows - 1) * numcols + (numcols - 1)] < 0) {
      bits[(numrows - 1) * numcols + (numcols - 1)] = 1;
      bits[(numrows - 2) * numcols + (numcols - 2)] = 1;
    }
    return bits;
  }

  function dmBuildSymbol(placement, sym) {
    var regions = Math.sqrt(sym.regions);
    var dataW = sym.mw * regions;
    var dataH = sym.mh * regions;
    var W = dataW + 2 * regions;
    var H = dataH + 2 * regions;
    var out = [];
    for (var i = 0; i < W * H; i++) out.push(0);

    var my = 0;
    for (var y = 0; y < dataH; y++) {
      if (y % sym.mh === 0) {
        for (var x0 = 0; x0 < W; x0++) out[my * W + x0] = (x0 % 2 === 0) ? 1 : 0;
        my++;
      }
      var mx = 0;
      for (var x = 0; x < dataW; x++) {
        if (x % sym.mw === 0) {
          out[my * W + mx] = 1;
          mx++;
        }
        out[my * W + mx] = placement[y * dataW + x] === 1 ? 1 : 0;
        mx++;
        if (x % sym.mw === sym.mw - 1) {
          out[my * W + mx] = (y % 2 === 0) ? 1 : 0;
          mx++;
        }
      }
      my++;
      if (y % sym.mh === sym.mh - 1) {
        for (var x1 = 0; x1 < W; x1++) out[my * W + x1] = 1;
        my++;
      }
    }
    return { cols: W, rows: H, bits: out.join('') };
  }

  function dataMatrixEncode(text, opts) {
    if (!text.length) throw new Error('请输入条码数据');
    var gs1 = !!(opts && opts.gs1);
    var tokens = dmTokens(text, gs1);
    var cws = dmAsciiCodewords(tokens);

    var sym = dmSymbolFor(cws.length);
    // 填充：首个填充码固定为 129，其后按 253 状态随机化
    if (cws.length < sym.data) {
      cws.push(129);
      while (cws.length < sym.data) {
        var pos = cws.length + 1;
        var r = ((149 * pos) % 253) + 1;
        var tmp = 129 + r;
        if (tmp > 254) tmp -= 254;
        cws.push(tmp);
      }
    }

    var full = dmAddECC(cws, sym);
    var dataW = sym.mw * Math.sqrt(sym.regions);
    var dataH = sym.mh * Math.sqrt(sym.regions);
    var placement = dmPlace(full, dataW, dataH);
    var matrix = dmBuildSymbol(placement, sym);

    var px = matrix.cols + '×' + matrix.rows;
    return {
      matrix: matrix,
      text: text,
      note: 'ECC200 · ' + px + ' 模块 · ' + sym.data + ' 数据码字'
    };
  }

  /* ---------------- 注册 ---------------- */

  lib.register([
    {
      id: 'pdf417',
      label: 'PDF417',
      sample: 'PDF417-2024-0001',
      hint: '堆叠式二维条码，容量大，适合票据、物流与资产标签',
      kind: '2d',
      encode: function (t, opts) { return pdf417Encode(t, opts); }
    },
    {
      id: 'datamatrix',
      label: 'DataMatrix（ECC200）',
      sample: 'DM-2024-0001',
      hint: '方形二维条码，尺寸小、容错强，适合器械 UDI 与小标签',
      kind: '2d',
      encode: function (t) { return dataMatrixEncode(t, { gs1: false }); }
    },
    {
      id: 'gs1datamatrix',
      label: 'GS1 DataMatrix（UDI）',
      sample: '(01)12345678901231(17)271231(10)LOT001',
      hint: '括号写应用标识符，(AI) 编码为 FNC1，符合 GS1 规范',
      kind: '2d',
      encode: function (t) { return dataMatrixEncode(t, { gs1: true }); }
    }
  ]);
})(typeof window !== 'undefined' ? window : this);
