from dataclasses import dataclass


@dataclass
class Settings:
    APP_NAME: str = "KalamReader"
    HOST: str = "127.0.0.1"
    PORT: int = 8765


settings = Settings()
