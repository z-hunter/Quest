---
type: Groma Group
title: Scene model and rendering
groma:
  id: scanline-web-app-scene-model-and-rendering
  icon: eye
description: Models scenes, spatial objects, camera interaction, and their Canvas rendering.
---

Scene data carries entity hierarchy and spatial affordances. SceneTextLayer provides a semantic projection of spatial state used by parser, NPC perception, and actor-aware actions. Box3D surfaces bridge into managed Quads and 3D parallax; SceneRenderer and SceneInteraction handle drawing and picking.

## Members

- [Actor](../systems/quest/containers/scanline-web-app/components/actor.md "actor")
- [Box3DObject](../systems/quest/containers/scanline-web-app/components/box3dobject.md "box3dobject")
- [Entity](../systems/quest/containers/scanline-web-app/components/entity.md "entity")
- [EntityPrefabs](../systems/quest/containers/scanline-web-app/components/entityprefabs.md "entityprefabs")
- [Folder](../systems/quest/containers/scanline-web-app/components/folder.md "folder")
- [PolygonObject](../systems/quest/containers/scanline-web-app/components/polygonobject.md "polygonobject")
- [PortalEntrySurface](../systems/quest/containers/scanline-web-app/components/portalentrysurface.md "portalentrysurface")
- [QuadObject](../systems/quest/containers/scanline-web-app/components/quadobject.md "quadobject")
- [SceneObject](../systems/quest/containers/scanline-web-app/components/sceneobject.md "sceneobject")
- [Triggerbox](../systems/quest/containers/scanline-web-app/components/triggerbox.md "triggerbox")
- [Walkbox](../systems/quest/containers/scanline-web-app/components/walkbox.md "walkbox")
- [Scene](../systems/quest/containers/scanline-web-app/components/scene.md "scene")
- [SceneCamera](../systems/quest/containers/scanline-web-app/components/scenecamera.md "scenecamera")
- [SceneInteraction](../systems/quest/containers/scanline-web-app/components/sceneinteraction.md "sceneinteraction")
- [SceneLog](../systems/quest/containers/scanline-web-app/components/scenelog.md "scenelog")
- [SceneManager](../systems/quest/containers/scanline-web-app/components/scenemanager.md "scenemanager")
- [SceneSpatialValidator](../systems/quest/containers/scanline-web-app/components/scenespatialvalidator.md "scenespatialvalidator")
- [SceneSubscene](../systems/quest/containers/scanline-web-app/components/scenesubscene.md "scenesubscene")
- [SceneTextLayer](../systems/quest/containers/scanline-web-app/components/scenetextlayer.md "scenetextlayer")
- [SpatialTypes](../systems/quest/containers/scanline-web-app/components/spatialtypes.md "spatialtypes")
- [QuadTextureRaster](../systems/quest/containers/scanline-web-app/components/quadtextureraster.md "quadtextureraster")
- [SceneRenderer](../systems/quest/containers/scanline-web-app/components/scenerenderer.md "scenerenderer")
- [StaticImageCache](../systems/quest/containers/scanline-web-app/components/staticimagecache.md "staticimagecache")
- [ThreeDParallaxSystem](../systems/quest/containers/scanline-web-app/components/threedparallaxsystem.md "threedparallaxsystem")
- [Parallax](../systems/quest/containers/scanline-web-app/components/parallax.md "parallax")
- [StaticLayerCache](../systems/quest/containers/scanline-web-app/components/staticlayercache.md "staticlayercache")
- [QuadTextureCache](../systems/quest/containers/scanline-web-app/components/quadtexturecache.md "quadtexturecache")
- [Box3DFragmentCache](../systems/quest/containers/scanline-web-app/components/box3dfragmentcache.md "box3dfragmentcache")
- [Mirror compositing](../systems/quest/containers/scanline-web-app/components/mirrorrenderer.md "mirrorrenderer")
- [Mirror geometry and draw planning](../systems/quest/containers/scanline-web-app/components/mirrorcommands.md "mirrorcommands")
- [Mirror viewport and optical plane](../systems/quest/containers/scanline-web-app/components/mirrorviewport.md "mirrorviewport")
- [Mirror actor artwork](../systems/quest/containers/scanline-web-app/components/mirroractorvisuals.md "mirroractorvisuals")
- [Canvas visual filters](../systems/quest/containers/scanline-web-app/components/canvasvisuals.md "canvasvisuals")
