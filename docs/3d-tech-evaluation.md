# 3D 기술 검토 (2026-12-21)

사용자가 제안한 5가지 기술을 라이선스·한국 사용 가능 여부·실행 환경
(GPU 없음, RAM 약 8GB) 기준으로 검토한 결과다.

| 기술 | 라이선스 | 판단 |
| --- | --- | --- |
| MapAnything (Meta) | 코드 Apache-2.0, 기본 가중치 CC-BY-NC-4.0, Apache 가중치 별도 제공 | 보류. 사진→점군/깊이 복원이라 건물 모델 생성용이 아니고, GPU가 필요하다. Apache 가중치를 쓰면 상업 사용은 가능하다. |
| Blender MCP | 커뮤니티판 GPL-3.0(구버전 MIT), Blender Lab판 GPL-3.0 | 보류. 이미 Blender를 스크립트(bpy)로 직접 조작해 국회의사당을 만들었고, MCP는 같은 일을 대화형으로 하는 통로일 뿐이다. 상시 연결이 필요한데 이 환경에는 없다. |
| TRELLIS.2 (Microsoft) | 코드·가중치 MIT | 보류. 라이선스는 가장 깨끗하지만 NVIDIA GPU 24GB 이상이 필수라 이 환경에서 실행 불가. Hunyuan3D는 라이선스가 EU·영국·한국을 제외하므로 한국에서 사용 불가. |
| UniRig | MIT | 보류. NVIDIA GPU 8GB 이상 필요. 현재 괴수·로봇·거북이는 절차적 관절 애니메이션이라 리깅 대상 메시가 없다. |
| Poly Haven | 전 자산 CC0 (상업 사용·재배포 가능, 출처 표기 불필요) | 적용. 'Plastered Wall' 회벽 질감을 512px로 줄여 데이터 URI로 내장하고 건물 석재 텍스처에 입혔다. 이어서 잔디(Grass Ground)·아스팔트(Clean Asphalt)·기와(Grey Roof Tiles)·콘크리트 포장(Concrete Pavement)을 256px 데이터 URI로 내장해 섬 지면·언덕·도로·기와지붕·광장 포장에 multiply로 얇게 입혔다. 외부 요청 없이 오프라인 동작. |

GPU 환경이 생기면 TRELLIS.2로 건물·캐릭터 모델을 만들어 비교 경로
(`?model=blender` 방식)에 먼저 올려 판단하는 순서를 권한다. 기본 화면은
절차적 모델 유지가 기존 결정이다.

## 2026-12-22 재검토 (M3 Pro, RAM 18GB Mac)

위 표는 GPU가 없는 환경 기준이다. 이 Mac에서 달라진 점과 바로잡을 점만 적는다.

- **Blender MCP: 적용.** Blender 5.3.1과 Blender Lab 공식 MCP 서버 1.0.2
  (GPL-3.0)를 설치하고, 서버를 거쳐 청와대 모델을 만들었다(기본 화면에 사용). 서버는 이 Mac의
  localhost:9876에서만 열리고, 자동 시작은 꺼 두어 필요할 때만 켠다. 결과물은 삼각형
  약 5만 2천 개, 압축 후 535KB다.
- **TRELLIS.2: 라이선스 설명 정정.** 코드·가중치는 MIT지만 기본 파이프라인이 배경 제거에
  RMBG-2.0(CC BY-NC 4.0)을, 이미지 인식에 이용 승인이 필요한 DINOv3를 쓴다. 상업 이용
  전에는 이 둘을 바꾸거나 허락을 받아야 한다.

청와대 모델을 다시 만드는 명령(저장소 폴더에서 실행):

```bash
/Applications/Blender.app/Contents/MacOS/Blender --background --python scripts/blender/bluehouse.py -- "$PWD"
npx @gltf-transform/cli@4.2.1 meshopt --level high assets/models/bluehouse.glb assets/models/bluehouse.glb
```
