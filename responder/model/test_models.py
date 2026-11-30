from pathlib import Path
import laya
import cactus

BASE_DIR = Path(__file__).resolve().parent
LAYA_DIR = BASE_DIR / "laya-multilingual"
CACTUS_DIR = BASE_DIR / "cactus-mirage"
SAMPLE_IMAGE = CACTUS_DIR / "assets" / "overview.png"


def test_laya():
    print("\n--- Testing Laya Multilingual Decision Model ---")
    agent = laya.Agent(str(LAYA_DIR), vegaml=False)
    out = agent.predict(
        "Aag lag gayi hai building me, jaldi fire brigade bhejo!",
        {
            "emergency_type": {
                "type": "choice",
                "instructions": "Classify the emergency service needed.",
                "criteria": {
                    "fire": "fire, smoke, burning building",
                    "medical": "injury, ambulance, heart attack",
                    "police": "crime, theft, assault, threat",
                },
            }
        },
    )
    print("Laya output:", out["answers"]["emergency_type"])


def test_cactus():
    print("\n--- Testing Cactus Mirage Vision Model ---")
    mirage = cactus.Mirage(str(CACTUS_DIR / "mirage.cact"))
    result = mirage.describe(str(SAMPLE_IMAGE))
    print("Cactus Mirage output:", result)


if __name__ == "__main__":
    test_laya()
    test_cactus()
    print("\nAll local model tests completed successfully!")
